import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { safeNextPath } from "../lib/auth/redirect.ts";

test("adres powrotny po logowaniu: tylko ścieżki wewnątrz aplikacji", () => {
  // dozwolone
  assert.equal(safeNextPath("/upload"), "/upload");
  assert.equal(safeNextPath("/history?c=abc-123"), "/history?c=abc-123");
  assert.equal(safeNextPath("/profile#sekcja"), "/profile#sekcja");
  // obce adresy i sztuczki, które przeglądarki czytają jako inny serwer
  for (const evil of [
    "https://zlosliwa.pl",
    "http://zlosliwa.pl/upload",
    "//zlosliwa.pl",
    "///zlosliwa.pl",
    "/\\zlosliwa.pl",
    "\\\\zlosliwa.pl",
    "/\t/zlosliwa.pl",
    "/\n/zlosliwa.pl",
    "javascript:alert(1)",
    "zlosliwa.pl",
    "upload",
    "",
    "/" + "a".repeat(3000),
  ]) {
    assert.equal(safeNextPath(evil), null, JSON.stringify(evil));
  }
  // nie wracamy na /login (pętla) ani do API
  assert.equal(safeNextPath("/login"), null);
  assert.equal(safeNextPath("/login?next=/upload"), null);
  assert.equal(safeNextPath("/api/conversations"), null);
  // nie-tekst (np. ?next=a&next=b daje tablicę)
  assert.equal(safeNextPath(["/upload", "/history"]), null);
  assert.equal(safeNextPath(undefined), null);
});

test("proxy zapamiętuje cel, strona logowania i formularz go używają, a przycisk jest blokowany w trakcie", async () => {
  const proxy = await readFile("lib/auth/proxy.ts", "utf8");
  assert.match(proxy, /searchParams\.set\("next", next\)/);
  const page = await readFile("app/login/page.tsx", "utf8");
  assert.match(page, /const params = await searchParams;\s*const next = safeNextPath\(params\.next\) \?\? DEFAULT_AFTER_LOGIN;/);
  assert.match(page, /if \(await getUser\(\)\) redirect\(next\)/);
  const form = await readFile("app/login/login-form.tsx", "utf8");
  assert.match(form, /router\.replace\(safeNextPath\(next\)/, "formularz sam też sprawdza adres");
  assert.match(form, /disabled=\{isBusy \|\| email === "" \|\| password === ""\}/);
  assert.match(form, /isBusy \? "Sprawdzam…"/, "ten sam napis co na ekranie logowania w main");
  assert.match(form, /if \(!leaving\) setIsBusy\(false\)/, "po sukcesie przycisk zostaje zablokowany do zmiany strony");
});

test("wylogowanie: twarde przejście na /login, a powrót z pamięci stron i wylogowanie w innej karcie odświeżają widok", async () => {
  // Wylogowanie jest w jednej wspólnej funkcji (menu ⚙ i paleta poleceń wołają ją z app/actions.ts).
  const nav = await readFile("app/actions.ts", "utf8");
  assert.match(nav, /auth\.signOut\(\)/);
  assert.match(nav, /goToLogin\(\)/);
  const watcher = await readFile("app/auth-watcher.tsx", "utf8");
  assert.match(watcher, /event\.persisted/);
  assert.match(watcher, /SIGNED_OUT/);
  assert.match(watcher, /goToLogin\(\)/);
  const client = await readFile("lib/auth/client.ts", "utf8");
  assert.match(client, /window\.location\.replace\("\/login"\)/, "twarde przejście, które usuwa chronioną stronę z historii");
  assert.match(client, /if \(leavingToLogin\) return/, "tylko jedna nawigacja, nawet gdy wołają ją dwa miejsca naraz");
  assert.equal((nav + watcher).includes("location.replace"), false, "nawigacja tylko przez goToLogin");
  assert.match(await readFile("app/layout.tsx", "utf8"), /<AuthWatcher \/>/);
});
