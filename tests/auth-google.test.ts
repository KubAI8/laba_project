// Logowanie przez Google (Supabase Auth, przepływ PKCE po stronie serwera): start na /auth/google, wymiana kodu na /auth/callback,
// adres powrotu z bieżącego adresu aplikacji, tylko ścieżki wewnątrz aplikacji, komunikaty po polsku z naszej listy.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { OAUTH_ERRORS, oauthErrorMessage } from "../lib/auth/errors.ts";
import { safeNextPath } from "../lib/auth/redirect.ts";

const code = async (file: string) =>
  (await readFile(file, "utf8"))
    .split("\n")
    .filter((line) => !line.trim().startsWith("//"))
    .join("\n");

test("komunikaty po polsku: anulowanie i nieudane logowanie; obcy tekst z adresu nie jest wyświetlany", () => {
  assert.match(oauthErrorMessage("google-anulowane")!, /anulowane/);
  assert.match(oauthErrorMessage("google")!, /Nie udało się zalogować przez Google/);
  for (const bad of ["<b>HACK</b>", "toString", "__proto__", "", undefined, ["google"]]) {
    assert.equal(oauthErrorMessage(bad), null, JSON.stringify(bad));
  }
  assert.deepEqual(Object.keys(OAUTH_ERRORS).sort(), ["google", "google-anulowane"]);
});

test("adres powrotu nie prowadzi do tras logowania (/auth/*), żeby nie zapętlić logowania", () => {
  assert.equal(safeNextPath("/auth/callback"), null);
  assert.equal(safeNextPath("/auth/google"), null);
  assert.equal(safeNextPath("/auth"), null);
  assert.equal(safeNextPath("/history"), "/history");
});

test("start: POST na serwerze, provider google, adres powrotu z bieżącego adresu aplikacji, 303 na adres Google, bez kluczy w kodzie", async () => {
  const route = await code("app/auth/google/route.ts");
  assert.match(route, /export async function POST\(request: NextRequest\)/);
  assert.doesNotMatch(route, /export async function GET/, "bez GET: wstępne pobieranie strony nie zaczyna logowania");
  assert.match(route, /const origin = request\.nextUrl\.origin;/);
  assert.match(route, /new URL\("\/auth\/callback", origin\)/);
  assert.match(route, /const next = safeNextPath\(form\?\.get\("next"\)\) \?\? DEFAULT_AFTER_LOGIN;/);
  assert.match(route, /signInWithOAuth\(\{ provider: "google", options: \{ redirectTo: callback\.toString\(\) \} \}\)/);
  assert.match(route, /NextResponse\.redirect\(data\.url, 303\)/);
  assert.doesNotMatch(route, /localhost|127\.0\.0\.1/, "nic na sztywno");
  assert.doesNotMatch(route, /CLIENT_ID|CLIENT_SECRET|client_id|client_secret/i, "dane klienta Google są w panelu Supabase");
  assert.doesNotMatch(route, /getSupabase|getUserDb/, "trasa logowania nie dotyka danych");
});

test("powrót: wymiana kodu na sesję, tylko wewnętrzne adresy, anulowanie i błędy wracają na /login z kodem z listy", async () => {
  const route = await code("app/auth/callback/route.ts");
  assert.match(route, /export async function GET\(request: NextRequest\)/);
  assert.match(route, /const next = safeNextPath\(searchParams\.get\("next"\)\) \?\? DEFAULT_AFTER_LOGIN;/);
  assert.match(route, /exchangeCodeForSession\(code, flowId \? \{ flowId \} : undefined\)/);
  assert.match(route, /cancelled \? "google-anulowane" : "google"/);
  assert.match(route, /=== "access_denied"/, "odmowa na ekranie Google = anulowanie");
  assert.match(route, /if \(!code\) return backToLogin\("google"\);/);
  assert.match(route, /if \(error\) return backToLogin\("google"\);/);
  assert.match(route, /return NextResponse\.redirect\(new URL\(next, origin\)\);/);
  assert.doesNotMatch(route, /x-forwarded-host/i, "adres z żądania, nie z nagłówka od klienta");
  assert.doesNotMatch(route, /localhost|127\.0\.0\.1/);
  assert.doesNotMatch(route, /getSupabase|getUserDb/);
});

test("proxy nie przekierowuje tras logowania przez dostawcę (wymiana kodu dzieje się przed sesją)", async () => {
  const proxy = await code("lib/auth/proxy.ts");
  assert.match(proxy, /const isAuthFlow = path === "\/auth" \|\| path\.startsWith\("\/auth\/"\);/);
  assert.match(proxy, /if \(!signedIn && !isApi && !isLogin && !isAuthFlow\)/);
});

test("strona logowania: przycisk „Zaloguj przez Google” (formularz POST z next) obok logowania e-mailem, komunikat błędu w pigułce", async () => {
  const page = await code("app/login/page.tsx");
  assert.match(page, /oauthError=\{oauthErrorMessage\(params\.blad\)\}/);
  const form = await code("app/login/login-form.tsx");
  assert.match(form, /<form\s+action="\/auth\/google"\s+method="post"/);
  assert.match(form, /<input type="hidden" name="next" value=\{next\} \/>/);
  assert.match(form, /Zaloguj przez Google/);
  assert.match(form, /useState<Access>\(oauthError \? "failed" : "idle"\)/, "komunikat w tej samej pigułce co inne błędy logowania");
  assert.match(form, /signInWithPassword|\/api\/auth\/login/, "logowanie e-mailem zostaje");
});
