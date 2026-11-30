// Limit prób logowania z rosnącą blokadą (1, 3, 5, 10, 15 minut): czysta logika i podpięcie w trasie.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { FORGET_AFTER_MS, LOCK_STEPS_S, MAX_ATTEMPTS, lockedFor, newEntry, refresh, registerFailure, type Entry } from "../lib/login-limit.ts";

// Kolejne błędne hasła od zadanego stanu; zwraca ostatni wynik.
function fail(entry: Entry, times: number, now: number) {
  let current = entry;
  let lockSeconds = 0;
  for (let i = 0; i < times; i++) ({ entry: current, lockSeconds } = registerFailure(current, now));
  return { entry: current, lockSeconds };
}

test("kolejne blokady rosną: 1, 3, 5, 10, 15 minut, a potem zostaje 15", () => {
  assert.deepEqual(LOCK_STEPS_S, [60, 180, 300, 600, 900]);
  let entry = newEntry(0);
  const seen: number[] = [];
  for (let round = 0; round < 7; round++) {
    const result = fail(entry, MAX_ATTEMPTS, round * 10_000_000);
    seen.push(result.lockSeconds);
    entry = result.entry;
  }
  assert.deepEqual(seen, [60, 180, 300, 600, 900, 900, 900]);
});

test("pierwsze błędy nie blokują; piąty blokuje od razu (odliczanie widać po nim, nie po szóstej próbie)", () => {
  let entry = newEntry(1000);
  for (let i = 1; i < MAX_ATTEMPTS; i++) {
    const result = registerFailure(entry, 1000);
    assert.equal(result.lockSeconds, 0, `błąd ${i}`);
    assert.equal(result.entry.failures, i);
    entry = result.entry;
  }
  const last = registerFailure(entry, 1000);
  assert.equal(last.lockSeconds, 60);
  assert.deepEqual(last.entry, { failures: 0, level: 1, lockedUntil: 61_000, lastAt: 1000 });
});

test("odliczanie blokady: zaokrąglone w górę do pełnych sekund, po upływie 0", () => {
  const locked: Entry = { failures: 0, level: 1, lockedUntil: 61_000, lastAt: 1000 };
  assert.equal(lockedFor(locked, 1000), 60);
  assert.equal(lockedFor(locked, 1001), 60, "ułamek sekundy liczy się jako pełna");
  assert.equal(lockedFor(locked, 60_000), 1);
  assert.equal(lockedFor(locked, 61_000), 0);
  assert.equal(lockedFor(locked, 999_999), 0);
  assert.equal(lockedFor(newEntry(0), 0), 0);
});

test("po blokadzie jest nowa seria prób, ale poziom kary zostaje (kolejna blokada będzie dłuższa)", () => {
  const afterFirst = fail(newEntry(0), MAX_ATTEMPTS, 0).entry; // blokada 60 s
  const later = 70_000; // po upływie blokady
  const entry = refresh(afterFirst, later);
  assert.equal(lockedFor(entry, later), 0);
  assert.equal(entry.level, 1, "poziom nie jest zerowany przez samo odczekanie");
  const second = fail(entry, MAX_ATTEMPTS, later);
  assert.equal(second.lockSeconds, 180);
});

test("po długiej ciszy kary są zapominane, ale w trakcie blokady i krótko po niej nie", () => {
  const entry = fail(newEntry(0), MAX_ATTEMPTS, 0).entry; // blokada do 60 s, level 1
  assert.equal(refresh(entry, 30_000), entry, "w trakcie blokady ten sam wpis");
  assert.equal(refresh(entry, 70_000), entry, "krótko po blokadzie ten sam wpis");
  assert.deepEqual(refresh(entry, FORGET_AFTER_MS + 1), newEntry(FORGET_AFTER_MS + 1), "po długiej ciszy czysta karta");
  assert.deepEqual(refresh(undefined, 5), newEntry(5));
  // Blokada, która jeszcze trwa, nie jest zapominana nawet po bardzo długim czasie od ostatniego błędu (np. blokada 15 minut).
  const long: Entry = { failures: 0, level: 5, lockedUntil: FORGET_AFTER_MS * 3, lastAt: 0 };
  assert.equal(refresh(long, FORGET_AFTER_MS * 2), long);
});

test("trasa: korzysta z modułu limitu, piąty błąd zwraca 429 z Retry-After, a poprawne hasło zeruje licznik", () => {
  const route = read("app/api/auth/login/route.ts");
  assert.match(route, /from "\.\.\/\.\.\/\.\.\/\.\.\/lib\/login-limit"/);
  assert.match(route, /await supabase\.auth\.signInWithPassword\(\{ email, password \}\)/, "hasło sprawdza Supabase, nie wspólny sekret");
  assert.match(route, /if \(error\.code === "invalid_credentials"\) \{\s*const failure = registerFailure\(entry, now\);/, "do blokady liczą się tylko złe dane, nie awarie ani niepotwierdzony e-mail");
  assert.match(route, /const entry = refresh\(attempts\.get\(ip\), now\);/);
  assert.match(route, /const wait = lockedFor\(entry, now\);\s*if \(wait > 0\) return tooMany\(wait\);/);
  assert.match(route, /headers: \{ "Retry-After": String\(seconds\) \}/);
  assert.match(route, /const failure = registerFailure\(entry, now\);\s*attempts\.set\(ip, failure\.entry\);/);
  assert.match(route, /return failure\.lockSeconds > 0\s*\? tooMany\(failure\.lockSeconds\)\s*: Response\.json\(\{ ok: false, message: authErrorMessage\(error\) \}, \{ status: 401 \}\);/);
  assert.match(route, /attempts\.delete\(ip\);/);
  assert.doesNotMatch(route, /15 \* 60 \* 1000/, "stała 15-minutowa blokada nie wróciła");
});
