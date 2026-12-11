// Dane użytkowników: rozmowy, wiadomości i profil czyta i zapisuje klient ZALOGOWANEJ OSOBY (klucz publishable + jej token), więc bazy
// pilnuje RLS („tylko własne wiersze”). Baza wiedzy zostaje wspólna i na kluczu secret. Aplikacja nigdy nie zna user_id: wypełnia go baza.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

async function listFiles(dir: string, match: RegExp): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await listFiles(path, match)));
    else if (match.test(entry.name)) out.push(path);
  }
  return out;
}

// Kod bez komentarzy (komentarze wolno pisać o rzeczach, których kod nie robi).
const code = async (file: string) =>
  (await readFile(file, "utf8"))
    .split("\n")
    .filter((line) => !line.trim().startsWith("//"))
    .join("\n");

test("endpointy i strony rozmów oraz profilu używają klienta użytkownika (getUserDb), a nie klucza secret (getSupabase)", async () => {
  const userOnly = [
    "app/api/conversations/route.ts",
    "app/api/conversations/[id]/route.ts",
    "app/api/conversations/[id]/stop/route.ts",
    "app/api/profile/route.ts",
    "app/api/misje/route.ts",
    "app/history/page.tsx",
    "app/profile/page.tsx",
  ];
  for (const file of userOnly) {
    const source = await code(file);
    assert.match(source, /getUserDb\(\)/, `${file} bierze klienta zalogowanej osoby`);
    assert.doesNotMatch(source, /getSupabase/, `${file} nie sięga po klucz secret`);
  }
});

test("strona główna i agent mają oba klienty, każdy do swojej pracy (rozmowy i profil = użytkownik, baza wiedzy = secret)", async () => {
  const page = await code("app/page.tsx");
  assert.match(page, /loadProfile\(userDb\)/);
  assert.match(page, /loadConversationView\(userDb, requested\)/);
  assert.match(page, /loadLastConversation\(userDb\)/);
  assert.match(page, /countDocuments\(supabase\)/, "baza wiedzy zostaje na kluczu secret");
  assert.doesNotMatch(page, /loadProfile\(supabase\)|loadConversationView\(supabase|loadLastConversation\(supabase/);

  const agent = await code("app/api/agent/route.ts");
  for (const call of [/startRun\(userDb,/, /watchRun\(userDb,/, /saveExchange\(userDb,/, /nameConversation\(userDb,/, /loadProfile\(userDb\)/, /createProfileTool\(userDb,/]) {
    assert.match(agent, call, `agent: ${call}`);
  }
  assert.match(agent, /createKnowledgeTool\(db, /, "baza wiedzy: klucz secret");
  assert.match(agent, /createZachetaTool\(db\)/, "zachęty czytają bazę wiedzy: klucz secret");
  assert.match(agent, /lookupKnowledge\(getSupabase\(\)/, "tryb analizy: baza wiedzy kluczem secret");
  assert.doesNotMatch(
    agent,
    /(startRun|watchRun|saveExchange|nameConversation|loadProfile|createProfileTool)\((supabase|db)\b/,
    "żadna praca na danych użytkownika nie dostaje klucza secret",
  );
  assert.match(agent, /if \(started === "foreign"\)[\s\S]*status: 404/, "cudze id rozmowy: 404, bez zdradzania, że istnieje");
});

test("notatki: tylko w bazie, klientem zalogowanej osoby — bez klucza secret i bez wspólnej pamięci serwera", async () => {
  const notes = await code("lib/notes.ts");
  assert.match(notes, /from\("notes"\)/);
  assert.doesNotMatch(notes, /getSupabase|SUPABASE_SECRET_KEY/);
  assert.doesNotMatch(notes, /^(let|var) |^const \w+(: [^=]+)? = (\[|new (Map|Set))/m, "żadnej listy na poziomie modułu");
  assert.match(await code("app/api/agent/route.ts"), /notatki: createNotesTool\(userDb,/);
});

test("baza wiedzy zostaje wspólna i na kluczu secret (documents i chunks nie mają polityk dla użytkowników)", async () => {
  for (const file of [
    "app/api/knowledge/upload/route.ts",
    "app/api/knowledge/ingest/route.ts",
    "app/api/knowledge/search/route.ts",
    "app/api/knowledge/documents/[id]/route.ts",
    "app/upload/page.tsx",
  ]) {
    const source = await code(file);
    assert.match(source, /getSupabase\(\)/, `${file} nadal czyta bazę wiedzy kluczem secret`);
    assert.doesNotMatch(source, /getUserDb/, `${file}: bez klienta użytkownika`);
  }
});

test("aplikacja nigdy nie zna ani nie wysyła user_id (wypełnia go baza), a tożsamość zostaje tylko w getClaims", async () => {
  const files = [...(await listFiles("app", /\.tsx?$/)), ...(await listFiles("lib", /\.tsx?$/)), "proxy.ts"];
  // Wyjątek: tabele api_usage i security_events są bez polityk i obsługuje je klucz secret, więc tylko te pliki
  // same podają user_id (ze zweryfikowanej sesji).
  const limiter = join("lib", "rate-limit.ts");
  // Panel administratora (tylko serwer, po sprawdzeniu ADMIN_EMAILS) czyta te same tabele i Auth kluczem secret, więc też podaje user_id.
  const adminModules = [join("lib", "admin-data.ts"), join("lib", "admin-stats.ts"), join("lib", "admin-users.ts")];
  const secretTables = [limiter, join("lib", "security-events.ts"), join("lib", "security-report.ts"), ...adminModules];
  for (const file of files.filter((file) => !secretTables.includes(file))) {
    assert.doesNotMatch(await code(file), /user_id|userId/, `${file} nie operuje identyfikatorem użytkownika`);
  }
  assert.match(await code(limiter), /user_id: caller\.id/);
  assert.match(await code(join("lib", "auth", "rate-limit.ts")), /takeQuota\(getSupabase\(\), await getUser\(\),/, "kto = ze zweryfikowanej sesji");
  const db = await code("lib/auth/user-db.ts");
  assert.match(db, /getAuthEnv\(\)/, "klucz publishable (NEXT_PUBLIC_…), nie secret");
  assert.doesNotMatch(db, /SUPABASE_SECRET_KEY|getSupabase\(/);
  assert.match(db, /Authorization: `Bearer \$\{token\}`/, "baza dostaje token zalogowanej osoby");
  assert.match(db, /persistSession: false/, "klient bez stanu");
  assert.match(db, /autoRefreshToken: false/, "klient nie odświeża tokenu po wysłaniu odpowiedzi");
  assert.doesNotMatch(await code("lib/auth/user.ts"), /getSession\(\)/, "tożsamość tylko z getClaims");
  // getSession() po stronie serwera tylko w user-db (przekazanie tokenu bazie), nigdzie indziej w lib/ ani w trasach.
  for (const file of [...(await listFiles("lib", /\.tsx?$/)), ...(await listFiles("app/api", /\.tsx?$/))]) {
    if (file === join("lib", "auth", "user-db.ts")) continue;
    assert.doesNotMatch(await code(file), /\.getSession\(\)/, `${file} nie czyta sesji bez weryfikacji`);
  }
});

test("cudze id rozmowy (wymyśla je przeglądarka) nie pozwala pisać do cudzej rozmowy, a dwa pierwsze zapisy profilu naraz nie dają błędu", async () => {
  const conversations = await code("lib/conversations.ts");
  assert.match(
    conversations,
    /const owned = await supabase\.from\("conversations"\)\.select\("id"\)\.eq\("id", conversationId\)\.maybeSingle\(\);\s*if \(owned\.error\) throw owned\.error;\s*if \(!owned\.data\) throw new Error/,
    "zapis po upsercie sprawdza, czy rozmowa jest widoczna dla zalogowanej osoby",
  );
  const runs = await code("lib/conversation-runs.ts");
  assert.match(runs, /if \(!state\.data\) return "foreign";/);
  assert.match(runs, /Promise<"started" \| "busy" \| "foreign">/);
  const profile = await code("lib/profile.ts");
  assert.match(profile, /inserted\.error\.code === "23505" && !retried\) return saveNow\(supabase, update, true\)/);
});
