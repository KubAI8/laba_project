import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { GENERIC_AUTH_ERROR, MIN_PASSWORD_LENGTH, authErrorMessage } from "../lib/auth/errors.ts";
import { safeNextPath } from "../lib/auth/redirect.ts";

async function listFiles(dir: string, match: RegExp): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await listFiles(path, match)));
    else if (match.test(entry.name)) out.push(path);
  }
  return out;
}

const HANDLER = /export async function (GET|POST|PUT|PATCH|DELETE)\b/g;
const PUBLIC_LOGIN_ROUTE = join("app", "api", "auth", "login", "route.ts");
// Endpointy dla automatu: zamiast sesji sprawdzają sekret z nagłówka Authorization. Nowy wpis wymaga świadomej decyzji.
const AUTOMATION_ROUTES = [join("app", "api", "cron", "morning", "route.ts"), join("app", "api", "webhook", "route.ts")];

test("endpointy dla automatu: każdy handler najpierw sprawdza sekret z nagłówka, zanim dotknie bazy, modelu albo treści żądania", async () => {
  for (const file of AUTOMATION_ROUTES) {
    const source = await readFile(file, "utf8");
    assert.match(source, /import \{ requireBearerSecret \} from ".*lib\/auth\/automation"/, `${file} używa bramki z lib/auth/automation`);
    const chunks = source.split(HANDLER);
    assert.ok(chunks.length > 2, `${file} ma handler`);
    for (let i = 2; i < chunks.length; i += 2) {
      const body = chunks[i];
      const gate = body.indexOf("requireBearerSecret(req, ");
      assert.ok(gate >= 0, `${file}: handler sprawdza sekret`);
      assert.match(body, /if \(denied\) return denied;/);
      for (const touch of ["getSupabase(", "req.json(", "req.text(", "createOpenRouter(", "createBriefing(", "reactToEvent(", "generateText(", "fetch("]) {
        const at = body.indexOf(touch);
        assert.ok(at === -1 || at > gate, `${file}: ${touch} dopiero po sprawdzeniu sekretu`);
      }
    }
  }
});

test("logowanie: jedyny endpoint bez sesji, z blokadą po błędach, a reszta app/api go nie zna", async () => {
  const all = (await listFiles("app/api", /^route\.ts$/)).filter((file) => !AUTOMATION_ROUTES.includes(file));
  const publicRoutes: string[] = [];
  for (const file of all) {
    const source = await readFile(file, "utf8");
    if (!/requireSession/.test(source)) publicRoutes.push(file);
  }
  assert.deepEqual(publicRoutes, [PUBLIC_LOGIN_ROUTE], "tylko logowanie działa bez sesji");
  const login = await readFile(PUBLIC_LOGIN_ROUTE, "utf8");
  assert.match(login, /export async function POST/);
  assert.match(login, /lockedFor\(ipEntry, now\)[\s\S]*lockedFor\(emailEntry, now\)/, "blokada po adresie i po e-mailu (lib/login-limit)");
  assert.match(login, /signInWithPassword/, "hasło sprawdza Supabase");
  assert.doesNotMatch(login, /getSupabase\(|streamText\(|generateText\(/, "logowanie nie dotyka bazy aplikacji ani modelu");
});

test("wspólne hasło: lib/session.ts nie istnieje i nikt go nie importuje", async () => {
  assert.equal(existsSync("lib/session.ts"), false);
  assert.equal(existsSync("app/api/login/route.ts"), false);
  assert.equal(existsSync("app/api/logout/route.ts"), false);
  const files = [...(await listFiles("app", /\.tsx?$/)), ...(await listFiles("lib", /\.tsx?$/)), "proxy.ts"];
  for (const file of files) {
    const source = await readFile(file, "utf8");
    assert.doesNotMatch(source, /lib\/session|\.\/session"/, `${file} nie importuje starej sesji`);
    assert.doesNotMatch(source, /CHAT_PASSWORD|SESSION_SECRET|isValidSession|SESSION_COOKIE/, `${file} bez śladów wspólnego hasła`);
  }
});

test("endpointy: każdy handler najpierw sprawdza zalogowanego użytkownika, zanim dotknie bazy, modelu albo treści żądania", async () => {
  // Jedyny publiczny endpoint to logowanie (zakłada sesję, więc nie może jej wymagać); ma osobny test niżej.
  const routes = (await listFiles("app/api", /^route\.ts$/)).filter((file) => file !== PUBLIC_LOGIN_ROUTE && !AUTOMATION_ROUTES.includes(file));
  // 16 = 14 dotychczasowych + /api/profile/password (ustawianie i zmiana hasła) + /api/profile/avatar (własne zdjęcie profilowe).
  // 17 = + /api/email-triage (misja „Triage maili”).
  // 18 = + /api/misje.
  assert.equal(routes.length, 18, "znaleziono wszystkie endpointy (nowy endpoint wymaga świadomej decyzji i sprawdzenia sesji)");
  for (const file of routes) {
    const source = await readFile(file, "utf8");
    assert.match(source, /import \{ requireSession \} from ".*lib\/auth\/user"/, `${file} używa bramki z lib/auth/user`);

    // Wspólne funkcje pomocnicze (guard) też muszą zaczynać się od sesji.
    const guard = source.match(/async function guard\([^)]*\)[^{]*\{([\s\S]*?)\n\}/);
    if (guard) assert.ok(guard[1].trimStart().startsWith("const denied = await requireSession()"), `${file}: guard() zaczyna od sesji`);

    const chunks = source.split(HANDLER).slice(0); // [przed, metoda, ciało, metoda, ciało…]
    let handlers = 0;
    for (let i = 2; i < chunks.length; i += 2) {
      handlers += 1;
      const body = chunks[i];
      const gate = Math.min(
        ...["await requireSession()", "await guard("].map((marker) => (body.includes(marker) ? body.indexOf(marker) : Infinity)),
      );
      assert.ok(Number.isFinite(gate), `${file}: handler sprawdza sesję`);
      for (const touch of ["getSupabase(", "getUserDb(", "req.json(", "req.formData(", "streamText(", "generateText(", "generateObject(", "fetch(", "await params"]) {
        const at = body.indexOf(touch);
        assert.ok(at === -1 || at > gate, `${file}: ${touch} dopiero po sprawdzeniu sesji`);
      }
    }
    assert.ok(handlers > 0, `${file} ma handler`);
  }
});

test("bez sesji endpoint odpowiada 401 w obu formatach, z których czytają klienci (message i error)", async () => {
  const full = await readFile("lib/auth/user.ts", "utf8");
  const source = full.split("\n").filter((line) => !line.trim().startsWith("//")).join("\n"); // bez komentarzy
  assert.match(source, /status: 401/);
  assert.match(source, /error: message, message/);
  assert.match(source, /getClaims\(\)/, "tożsamość z zweryfikowanego tokenu");
  assert.doesNotMatch(source, /getSession\(\)/, "serwer nie ufa samemu ciasteczku");
});

test("strony są dynamiczne: cookies() czytane pierwsze i poza try/catch, żeby Next nie zbudował ich jako statycznych", async () => {
  const server = await readFile("lib/auth/server.ts", "utf8");
  assert.ok(server.indexOf("await cookies()") > 0 && server.indexOf("await cookies()") < server.indexOf("getAuthEnv()"), "cookies() przed sprawdzeniem konfiguracji");
  const user = await readFile("lib/auth/user.ts", "utf8");
  const code = user.split("\n").filter((line) => !line.trim().startsWith("//")).join("\n");
  assert.ok(code.indexOf("await createClient()") < code.indexOf("try {"), "createClient() poza try/catch w getUser");
});

test("strony: każda poza /login przekierowuje niezalogowanego (a „/” pokazuje mu stronę powitalną), zanim przeczyta dane", async () => {
  for (const file of ["app/page.tsx", "app/dashboard/page.tsx", "app/history/page.tsx", "app/profile/page.tsx", "app/upload/page.tsx", "app/email-triage/page.tsx", "app/misje/page.tsx", "app/briefings/page.tsx"]) {
    const source = await readFile(file, "utf8");
    // Dwie równoważne formy: samo sprawdzenie albo zapamiętanie użytkownika (strona profilu potrzebuje jego e-maila do sekcji hasła).
    // „/” zamiast przekierowania pokazuje niezalogowanemu stronę powitalną — też zanim cokolwiek przeczyta z bazy.
    const gate = Math.max(
      source.indexOf('if (!(await getUser())) redirect("/login");'),
      file === "app/page.tsx" ? source.indexOf("if (!(await getUser())) return <Landing />;") : -1,
      source.indexOf('const user = await getUser();\n  if (!user) redirect("/login");'),
    );
    assert.ok(gate > 0, `${file} przekierowuje na /login (albo „/” pokazuje stronę powitalną)`);
    for (const touch of ["getSupabase()", "getUserDb()", "loadProfile(", "readProfile(", "listDocuments(", "listConversations(", "listBriefings("]) {
      const at = source.indexOf(touch);
      assert.ok(at === -1 || at > gate, `${file}: ${touch} dopiero po sprawdzeniu użytkownika`);
    }
  }
  const login = await readFile("app/login/page.tsx", "utf8");
  assert.match(login, /if \(await getUser\(\)\) redirect\(next\)/, "zalogowany nie siedzi na /login");
});

test("proxy: odświeża sesję, nie przekierowuje /api ani /login, a brak konfiguracji to brak dostępu", async () => {
  const proxy = await readFile("proxy.ts", "utf8");
  assert.match(proxy, /export async function proxy\(/);
  assert.match(proxy, /_next\/static\|_next\/image/);
  const session = await readFile("lib/auth/proxy.ts", "utf8");
  assert.match(session, /getClaims\(\)/);
  assert.match(session, /!signedIn && !isApi && !isLogin/);
  assert.match(session, /redirect\.cookies\.set\(cookie\)/, "przekierowanie niesie odświeżone ciasteczka");
  assert.match(await readFile("lib/auth/config.ts", "utf8"), /if \(!url \|\| !key\) return null/);
});

test("błędy logowania i rejestracji są po polsku", () => {
  assert.equal(authErrorMessage({ code: "invalid_credentials" }), "Nieprawidłowy e-mail lub hasło.");
  assert.match(authErrorMessage({ code: "user_already_exists" }), /już istnieje/);
  assert.match(authErrorMessage({ code: "email_exists" }), /już istnieje/);
  assert.match(authErrorMessage({ code: "weak_password" }), new RegExp(`co najmniej ${MIN_PASSWORD_LENGTH} znaków`));
  assert.match(authErrorMessage({ code: "over_request_rate_limit" }), /Za dużo prób/);
  assert.match(authErrorMessage({ code: "email_address_invalid" }), /poprawny adres e-mail/);
  assert.match(authErrorMessage({ code: "signup_disabled" }), /wyłączone/);
  assert.match(authErrorMessage({ name: "AuthRetryableFetchError", status: 0 }), /Brak połączenia/);
  assert.equal(authErrorMessage({ code: "cos_nowego", message: "Some English text" }), GENERIC_AUTH_ERROR);
  assert.equal(authErrorMessage(null), GENERIC_AUTH_ERROR);
  assert.ok(!/[Ii]nvalid|[Uu]ser|[Pp]assword/.test(authErrorMessage({ code: "x", message: "Invalid login credentials" })), "angielski tekst Supabase nie trafia do użytkownika");
});

test("formularz: dwie zakładki, minimum 8 znaków i przejście do czatu po sukcesie", async () => {
  const form = await readFile("app/login/login-form.tsx", "utf8");
  assert.match(form, /Zaloguj się/);
  assert.match(form, /Załóż konto/);
  assert.equal(MIN_PASSWORD_LENGTH, 8);
  assert.match(form, /password\.length < MIN_PASSWORD_LENGTH/);
  assert.match(form, /router\.replace\(safeNextPath\(next\) \?\? DEFAULT_AFTER_LOGIN\)/);
  assert.match(form, /Konto zostało założone\. Przechodzę do czatu/, "po udanej rejestracji użytkownik widzi potwierdzenie");
  assert.match(form, /identities\?\.length === 0/, "istniejące konto przy włączonym potwierdzaniu e-maili");
});
