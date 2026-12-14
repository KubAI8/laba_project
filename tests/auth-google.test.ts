// Logowanie przez Google (Supabase Auth, przepływ PKCE po stronie serwera): start na /auth/google, wymiana kodu na /auth/callback,
// adres powrotu z bieżącego adresu aplikacji, tylko ścieżki wewnątrz aplikacji, komunikaty po polsku z naszej listy.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { OAUTH_ERRORS, oauthErrorMessage } from "../lib/auth/errors.ts";
import { safeNextPath } from "../lib/auth/redirect.ts";
import { accountDisplay, accountInfo, firstName, googleFirstName } from "../lib/auth/display.ts";
import { AVATAR_MAX_BYTES, imageType } from "../lib/avatar-image.ts";

// Pola z prawdziwego konta Google (auth.users.raw_user_meta_data, odczyt nazw pól 01.12.2026):
// iss, sub, name, email, picture, full_name, avatar_url, provider_id, email_verified, phone_verified.
const googleUser = {
  email: "jan@example.com",
  user_metadata: {
    iss: "https://accounts.google.com",
    sub: "123",
    name: "Jan Kowalski",
    email: "jan@example.com",
    picture: "https://lh3.googleusercontent.com/a/obrazek-picture",
    full_name: "Jan Kowalski",
    avatar_url: "https://lh3.googleusercontent.com/a/obrazek",
    provider_id: "123",
    email_verified: true,
    phone_verified: false,
  },
};

test("chip profilu: konto Google bez imienia w profilu pokazuje samo imię z Google (bez nazwiska) i avatar (avatar_url)", () => {
  assert.deepEqual(accountDisplay(googleUser), {
    label: "Jan",
    initial: "J",
    avatar: "https://lh3.googleusercontent.com/a/obrazek",
    title: "Profil i konto · zalogowano jako jan@example.com",
  });
});

test("chip profilu: imię z profilu ma pierwszeństwo i też tylko pierwsze słowo; małe litery z Google dostają wielką literę", () => {
  assert.equal(accountDisplay(googleUser, "Kuba Test")?.label, "Kuba");
  const lower = { ...googleUser, user_metadata: { ...googleUser.user_metadata, full_name: "jakub pieśniak" } };
  assert.equal(accountDisplay(lower)?.label, "Jakub");
});

test("chip profilu: zapas na drugie nazwy pól od Google (name, picture), gdy pierwszych brakuje", () => {
  const meta = { ...googleUser.user_metadata, full_name: undefined, avatar_url: undefined };
  const shown = accountDisplay({ ...googleUser, user_metadata: meta });
  assert.equal(shown?.label, "Jan");
  assert.equal(shown?.avatar, "https://lh3.googleusercontent.com/a/obrazek-picture");
});

test("chip profilu: konto e-mail bez imienia pokazuje część adresu przed @ (nie pełny adres) i inicjał zamiast avatara", () => {
  assert.deepEqual(accountDisplay({ email: "kuba@pm.me", user_metadata: {} }), {
    label: "kuba",
    initial: "K",
    avatar: null,
    title: "Profil i konto · zalogowano jako kuba@pm.me",
  });
  assert.equal(accountDisplay(null), null);
});

test("imię z Google do profilu: pierwsze słowo z wielką literą, tylko litery; śmieci odrzucone", () => {
  assert.equal(googleFirstName({ full_name: "jakub pieśniak" }), "Jakub");
  assert.equal(googleFirstName({ name: "Anna Maria Nowak" }), "Anna");
  assert.equal(googleFirstName({ full_name: "<b>x</b>" }), null);
  assert.equal(googleFirstName({}), null);
  assert.equal(firstName("Ola-Maria"), "Ola-Maria");
});

test("logowanie przez Google zapisuje samo imię do profilu tylko, gdy profil nie ma imienia (to, co ktoś ustawił sam, zostaje)", async () => {
  const route = await code("app/auth/callback/route.ts");
  assert.match(route, /await fillFirstName\(supabase, googleFirstName\(data\.user\?\.user_metadata\)\);/);
  assert.match(route, /if \(profile\.unavailable \|\| profile\.name\) return;\s*await saveProfile\(supabase, \{ imie: name \}\);/);
  assert.doesNotMatch(route, /user_id/, "user_id wpisuje baza");
});

test("chip profilu: imię z własnego wiersza profilu (RLS), odświeżane po zmianie profilu", async () => {
  const nav = await readFile("app/site-nav.tsx", "utf8");
  assert.match(nav, /supabase\.from\("user_profiles"\)\.select\("name"\)\.maybeSingle\(\)/);
  assert.match(nav, /setAccount\(accountDisplay\(data\.session\?\.user, name\)\)/);
  assert.match(nav, /window\.addEventListener\(PROFILE_UPDATED_EVENT, load\)/);
  assert.match(await readFile("app/profile/profile-editor.tsx", "utf8"), /window\.dispatchEvent\(new Event\(PROFILE_UPDATED_EVENT\)\)/);
});

test("hasło w profilu: endpoint sprawdza sesję najpierw, przy zmianie wymaga obecnego hasła, zmienia hasło tylko osobie z sesji", async () => {
  const route = await code("app/api/profile/password/route.ts");
  const gate = route.indexOf("await requireSession()");
  assert.ok(gate > 0 && gate < route.indexOf("req.json("), "sesja przed odczytem treści");
  assert.match(route, /haslo\.length < MIN_PASSWORD_LENGTH/);
  assert.match(route, /if \(haslo !== powtorz\) return failure\("Hasła się różnią/);
  assert.match(route, /const \{ data: current, error: userError \} = await supabase\.auth\.getUser\(\);/, "dane konta z serwera Supabase, nie z przeglądarki");
  assert.match(route, /if \(account\.hasPassword\) \{\s*if \(!obecne\) return failure\("Podaj obecne hasło\."\);/);
  assert.match(route, /signInWithPassword\(\{ email: account\.email, password: obecne \}\)/, "obecne hasło sprawdza Supabase");
  assert.match(route, /Obecne hasło jest nieprawidłowe\./);
  assert.match(route, /supabase\.auth\.updateUser\(\{ password: haslo, data: \{ password_set: true \} \}\)/);
  assert.doesNotMatch(route, /body\?\.(email|user_id|userId)/, "czyje hasło — wynika tylko z sesji");
  const page = await code("app/profile/page.tsx");
  assert.match(page, /<PasswordForm email=\{account\?\.email \?\? user\.email\} hasPassword=\{account\?\.hasPassword \?\? true\} \/>/);
  const form = await code("app/profile/password-form.tsx");
  assert.match(form, /fetch\("\/api\/profile\/password"/);
  assert.match(form, /\{!hasPassword && \(\s*<p className="subtle">\s*Konto z Google nie ma hasła/, "wyjaśnienie o Google tylko dla kont bez hasła");
  assert.match(form, /\{hasPassword && \(\s*<input[\s\S]*?placeholder="Obecne hasło"/, "przy zmianie pole na obecne hasło");
  assert.match(form, /className="login-status" data-access=\{status\.ok \? "granted" : "failed"\}/, "wynik w tej samej pigułce co logowanie");
});

test("konto: hasło ma konto e-mail albo Google z ustawionym hasłem; samo Google — bez hasła (pokazujemy „Ustaw hasło”)", () => {
  assert.equal(accountInfo({ email: "kuba@pm.me", app_metadata: { providers: ["email"] } })?.hasPassword, true);
  assert.equal(accountInfo({ ...googleUser, app_metadata: { providers: ["google"] } })?.hasPassword, false);
  assert.equal(accountInfo({ ...googleUser, identities: [{ provider: "google" }, { provider: "email" }] })?.hasPassword, true);
  const withPassword = { ...googleUser, app_metadata: { providers: ["google"] }, user_metadata: { ...googleUser.user_metadata, password_set: true } };
  assert.equal(accountInfo(withPassword)?.hasPassword, true);
  assert.deepEqual(accountInfo({ ...googleUser, app_metadata: { providers: ["google", "email"] } })?.providers, ["email", "google"]);
});

test("avatar: własne zdjęcie ma pierwszeństwo przed zdjęciem z Google; bez niego zdjęcie z Google; bez obu inicjał", () => {
  const own = "https://abc.supabase.co/storage/v1/object/public/avatars/u1/1.webp";
  const withOwn = { ...googleUser, user_metadata: { ...googleUser.user_metadata, avatar_custom: own } };
  assert.equal(accountDisplay(withOwn)?.avatar, own);
  assert.equal(accountDisplay(googleUser)?.avatar, "https://lh3.googleusercontent.com/a/obrazek");
  assert.equal(accountDisplay({ email: "kuba@pm.me", user_metadata: {} })?.avatar, null);
  assert.equal(accountInfo(withOwn)?.customAvatar, own);
  const bad = { ...googleUser, user_metadata: { ...googleUser.user_metadata, avatar_custom: "javascript:alert(1)" } };
  assert.equal(accountDisplay(bad)?.avatar, "https://lh3.googleusercontent.com/a/obrazek", "zły adres własnego zdjęcia = zdjęcie z Google");
});

test("avatar: typ zdjęcia rozpoznawany po bajtach (PNG, JPG, WebP), nie po nazwie", () => {
  assert.deepEqual(imageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0])), { type: "image/png", ext: "png" });
  assert.deepEqual(imageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), { type: "image/jpeg", ext: "jpg" });
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]);
  assert.deepEqual(imageType(webp), { type: "image/webp", ext: "webp" });
  assert.equal(imageType(new TextEncoder().encode("<svg onload=alert(1)>")), null, "SVG i inne pliki odrzucone");
  assert.equal(imageType(new Uint8Array([])), null);
  assert.equal(AVATAR_MAX_BYTES, 1_000_000);
});

test("avatar: endpoint sprawdza sesję najpierw, folder pliku z sesji na serwerze, zapis klientem zalogowanej osoby, usuwanie wraca do Google", async () => {
  const route = await code("app/api/profile/avatar/route.ts");
  for (const handler of ["POST", "DELETE"]) {
    const body = route.slice(route.indexOf(`export async function ${handler}`));
    assert.ok(body.indexOf("await requireSession()") >= 0 && body.indexOf("await requireSession()") < body.indexOf("await getUser()"), `${handler}: sesja najpierw`);
  }
  assert.ok(route.indexOf("await requireSession()") < route.indexOf("req.formData("), "sesja przed odczytem pliku");
  assert.match(route, /const path = `\$\{user\.id\}\/\$\{Date\.now\(\)\}\.\$\{image\.ext\}`;/, "folder = identyfikator z sesji (getClaims)");
  assert.match(route, /const image = imageType\(bytes\);\s*if \(!image\) return failure/);
  assert.match(route, /upsert: false/);
  assert.match(route, /updateUser\(\{ data: \{ avatar_custom: url \} \}\)/);
  assert.match(route, /updateUser\(\{ data: \{ avatar_custom: null \} \}\)/);
  assert.doesNotMatch(route, /form\?\.get\("(user|folder|path|id)"\)|getSupabase\(/, "ani folderu, ani klucza secret z przeglądarki");
  const picker = await code("app/profile/avatar-picker.tsx");
  assert.match(picker, /fetch\("\/api\/profile\/avatar", \{ method: "POST", body: form \}\)/);
  assert.match(picker, /fetch\("\/api\/profile\/avatar", \{ method: "DELETE" \}\)/);
  assert.match(picker, /Wróć do zdjęcia z Google/);
  assert.match(picker, /window\.dispatchEvent\(new Event\(PROFILE_UPDATED_EVENT\)\)/);
});

test("nagłówek: avatar tylko z adresu https (pola metadanych użytkownik może zmienić sam)", () => {
  for (const bad of ["javascript:alert(1)", "data:image/png;base64,AAAA", "http://example.com/a.png", "nie-adres", 42]) {
    const user = { ...googleUser, user_metadata: { ...googleUser.user_metadata, avatar_url: bad, picture: bad } };
    assert.equal(accountDisplay(user)?.avatar, null, String(bad));
  }
});

test("nagłówek: zwykły znacznik img z avatarem, bez wysyłania adresu naszej strony do Google", async () => {
  const nav = await readFile("app/site-nav.tsx", "utf8");
  assert.match(nav, /<img\s+className="nav-avatar"\s+src=\{avatar\}\s+alt=""\s+width=\{24\}\s+height=\{24\}\s+referrerPolicy="no-referrer"/);
  assert.doesNotMatch(nav, /next\/image/, "zwykły img, nie komponent Image");
});

test("brak albo zepsute zdjęcie: kółko z pierwszą literą imienia, nigdy pusty obrazek (dok i profil)", async () => {
  assert.equal(accountDisplay({ ...googleUser, user_metadata: { full_name: "jakub pieśniak" } })?.avatar, null, "konto Google bez zdjęcia");
  assert.equal(accountDisplay({ ...googleUser, user_metadata: { full_name: "jakub pieśniak" } })?.initial, "J");
  const nav = await readFile("app/site-nav.tsx", "utf8");
  assert.match(nav, /onError=\{\(\) => setBrokenSrc\(avatar\)\}/, "obrazek, który się nie wczyta, znika");
  assert.match(nav, /<span className="nav-avatar nav-avatar-initial" aria-hidden="true">\s*\{account\?\.initial \?\? "◎"\}/);
  const picker = await readFile("app/profile/avatar-picker.tsx", "utf8");
  assert.match(picker, /onError=\{\(\) => setBrokenSrc\(shown\)\}/);
  assert.match(picker, /<span className="avatar-big nav-avatar-initial" aria-hidden="true">\s*\{initial\}/);
});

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
  assert.match(proxy, /if \(!signedIn && !isApi && !isLogin && !isAuthFlow && !isLanding && !isReel && !isBrandFile\)/);
  // Bez logowania przechodzi tylko dokładnie „/” (strona powitalna), a nie wszystko, co się od „/” zaczyna.
  assert.match(proxy, /const isLanding = path === "\/";/);
  // To samo dla rolki: tylko dokładnie „/rolka”.
  assert.match(proxy, /const isReel = path === "\/rolka";/);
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
