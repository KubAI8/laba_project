// Limit prób logowania z rosnącą blokadą (1, 3, 5, 10, 15 minut): czysta logika i podpięcie w trasie.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { FORGET_AFTER_MS, LOCK_STEPS_S, MAX_ATTEMPTS, MAX_TRACKED, lockedFor, longestLock, newEntry, prune, refresh, registerFailure, type Entry } from "../lib/login-limit.ts";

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

test("trasa: korzysta z modułu limitu, piąty błąd zwraca 429 z Retry-After, a poprawne hasło zeruje licznik e-maila", () => {
  const route = read("app/api/auth/login/route.ts");
  assert.match(route, /from "\.\.\/\.\.\/\.\.\/\.\.\/lib\/login-limit"/);
  assert.match(route, /await supabase\.auth\.signInWithPassword\(\{ email, password \}\)/, "hasło sprawdza Supabase, nie wspólny sekret");
  assert.match(route, /if \(error\.code === "invalid_credentials"\) \{[\s\S]*?registerFailure\(ipEntry, now\);\s*const byEmail = registerFailure\(emailEntry, now\);/, "do blokady liczą się tylko złe dane (adres i e-mail), nie awarie ani niepotwierdzony e-mail");
  assert.match(route, /const ipEntry = refresh\(attempts\.get\(ipKey\), now\);\s*const ipWait = lockedFor\(ipEntry, now\);\s*if \(ipWait > 0\) return tooMany\(ipWait\);/);
  assert.match(route, /const emailEntry = refresh\(attempts\.get\(emailKey\), now\);\s*const emailWait = lockedFor\(emailEntry, now\);\s*if \(emailWait > 0\) return tooMany\(emailWait\);/);
  assert.match(route, /headers: \{ "Retry-After": String\(seconds\) \}/);
  assert.match(route, /attempts\.set\(ipKey, byIp\.entry\);\s*attempts\.set\(emailKey, byEmail\.entry\);\s*prune\(attempts, now\);/, "wpisy tylko przy błędzie, z górnym limitem rozmiaru");
  assert.match(route, /const lock = longestLock\(byIp\.lockSeconds, byEmail\.lockSeconds\);\s*return lock > 0 \? tooMany\(lock\) : Response\.json\(\{ ok: false, message: authErrorMessage\(error\) \}, \{ status: 401 \}\);/);
  assert.match(route, /attempts\.delete\(emailKey\);/, "sukces zeruje licznik e-maila");
  assert.doesNotMatch(route, /attempts\.delete\(ipKey\)/, "sukces nie zeruje licznika adresu (atakujący z własnym kontem zerowałby sobie próby)");
  assert.doesNotMatch(route, /15 \* 60 \* 1000/, "stała 15-minutowa blokada nie wróciła");
});

test("adres klienta: tylko z nagłówka platformy, nigdy z X-Forwarded-For, który ustawia klient (obejście blokady)", () => {
  const route = read("app/api/auth/login/route.ts");
  const ip = route.match(/function clientIp\(req: Request\) \{([\s\S]*?)\n\}/)?.[1] ?? "";
  assert.match(ip, /req\.headers\.get\("x-vercel-forwarded-for"\)/);
  assert.match(ip, /\|\| "local"/, "bez platformy jeden wspólny koszyk");
  assert.doesNotMatch(ip, /x-forwarded-for|x-real-ip/i, "nagłówki ustawiane przez klienta nie liczą się do adresu");
});

test("mapa liczników ma górny limit: najpierw wyrzuca zapomniane wpisy, potem najstarsze, a blokady w toku zostawia, gdy się da", () => {
  const map = new Map<string, Entry>();
  const old = 10_000_000;
  map.set("zapomniany", { failures: 2, level: 0, lockedUntil: 0, lastAt: 0 });
  map.set("blokada", { failures: 0, level: 1, lockedUntil: old + 60_000, lastAt: old });
  map.set("swiezy", { failures: 1, level: 0, lockedUntil: 0, lastAt: old });
  prune(map, old, 3);
  assert.equal(map.size, 3, "w limicie nic nie jest ruszane");
  // Tylko „zapomniany” (ostatnia aktywność w czasie 0) przekracza ciszę FORGET_AFTER_MS; reszta jest z czasu „old”, czyli z przyszłości.
  prune(map, FORGET_AFTER_MS + 1, 2);
  assert.deepEqual([...map.keys()].sort(), ["blokada", "swiezy"], "zapomniany wpis (bez blokady, po długiej ciszy) odpada pierwszy");
  prune(map, old, 1);
  assert.equal(map.size, 1, "gdy nadal za dużo, odpadają najstarsze");
  for (let i = 0; i < MAX_TRACKED + 50; i++) map.set(`email:${i}@x.pl`, newEntry(old));
  prune(map, old);
  assert.ok(map.size <= MAX_TRACKED, "zmyślone adresy nie zapchają pamięci");
});

test("z kilku liczników obowiązuje najdłuższa blokada, a bez blokad jest 0", () => {
  assert.equal(longestLock(0, 0), 0);
  assert.equal(longestLock(0, 60), 60);
  assert.equal(longestLock(180, 60), 180);
  assert.equal(longestLock(), 0);
});
