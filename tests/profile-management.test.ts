// Zarządzanie profilem: poprawianie i usuwanie pozycji, czyszczenie, jedna wersja imienia, powitanie.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AGENT_INSTRUCTIONS } from "../lib/chat-instructions.ts";
import { greetingText } from "../lib/greeting.ts";
import { clearProfile, loadProfile, readProfile, removeProfileEntry, saveProfile } from "../lib/profile.ts";
import { createFakeDb } from "./fake-db.ts";

const seeded = () => {
  const fake = createFakeDb();
  fake.tables.user_profiles.push({
    id: 1,
    name: "Kuba",
    preferences: { miasto: "Gdańsk", ulubione_jedzenie: "pierogi", poziom_absurdu: 4, nietykalne: ["rodzina"] },
    created_at: "x",
  });
  return fake;
};

test("powitanie: po imieniu, gdy profil je ma; bez imienia pyta, jak się zwracać", () => {
  assert.match(greetingText("Kuba"), /^Cześć, Kuba\. /);
  assert.doesNotMatch(greetingText("Kuba"), /Jak mam się do Ciebie zwracać/);
  assert.match(greetingText(null), /^Cześć\. /);
  assert.match(greetingText(null), /Jak mam się do Ciebie zwracać\?/);
});

test("imię: zmiana aktualizuje ten sam wiersz i zwraca poprzednie imię, bez drugiej wersji", async () => {
  const { db, tables } = seeded();
  const result = await saveProfile(db, { imie: "Jakub" });
  assert.equal(result.imie, "Jakub");
  assert.equal(result.poprzednieImie, "Kuba");
  assert.equal(tables.user_profiles.length, 1);
  assert.equal((await loadProfile(db)).name, "Jakub");
  // Preferencje zostają nietknięte.
  assert.equal((await loadProfile(db)).preferences.miasto, "Gdańsk");

  const same = await saveProfile(db, { imie: "Jakub" });
  assert.equal(same.poprzednieImie, undefined, "to samo imię nie jest „zmianą”");
});

test("imię: agent nie zapisze go jako fakt (to dałoby dwie wersje)", async () => {
  const { db, tables } = seeded();
  const result = await saveProfile(db, { fakty: { imie: "Ola", jak_sie_zwracac: "Olu", Imię: "Ola", imie_uzytkownika: "Ola", miasto: "Sopot" } });
  assert.deepEqual(result.zapisano, { miasto: "Sopot" });
  assert.deepEqual(result.odrzucone.map((r) => r.klucz).sort(), ["imie", "imie_uzytkownika", "imię", "jak_sie_zwracac"].sort());
  assert.match(result.odrzucone[0].powod, /polu imie/);
  assert.equal((await loadProfile(db)).name, "Kuba");
  assert.equal(JSON.stringify(tables.user_profiles).includes("Ola"), false);
});

test("usuwanie: jeden fakt znika, reszta zostaje; nieistniejący fakt to false", async () => {
  const { db, tables } = seeded();
  assert.equal(await removeProfileEntry(db, { klucz: "ulubione_jedzenie" }), true);
  assert.deepEqual(Object.keys((await loadProfile(db)).preferences).sort(), ["miasto", "nietykalne", "poziom_absurdu"]);
  assert.equal(await removeProfileEntry(db, { klucz: "ulubione_jedzenie" }), false);
  assert.equal(await removeProfileEntry(db, { klucz: "toString" }), false, "klucze z prototypu to nie fakty");
  assert.equal(tables.user_profiles.length, 1);
});

test("usuwanie: imię czyści kolumnę name (pusty tekst = brak), preferencje zostają", async () => {
  const { db, tables } = seeded();
  assert.equal(await removeProfileEntry(db, { imie: true }), true);
  assert.equal(tables.user_profiles[0].name, "");
  const profile = await loadProfile(db);
  assert.equal(profile.name, null);
  assert.equal(profile.preferences.miasto, "Gdańsk");
  assert.equal(await removeProfileEntry(db, { imie: true }), false, "drugi raz nie ma czego usuwać");
});

test("usuwanie: bez profilu nic się nie dzieje", async () => {
  const { db, tables } = createFakeDb();
  assert.equal(await removeProfileEntry(db, { imie: true }), false);
  assert.equal(await removeProfileEntry(db, { klucz: "miasto" }), false);
  await clearProfile(db);
  assert.equal(tables.user_profiles.length, 0, "czyszczenie nie tworzy wiersza");
});

test("czyszczenie: profil pusty, ale ten sam wiersz — kolejny zapis go aktualizuje", async () => {
  const { db, tables } = seeded();
  await clearProfile(db);
  assert.deepEqual(await readProfile(db), { name: null, preferences: {} });
  assert.equal(tables.user_profiles.length, 1);

  await saveProfile(db, { imie: "Ola", fakty: { miasto: "Sopot" } });
  assert.equal(tables.user_profiles.length, 1, "nie powstał drugi wiersz");
  assert.deepEqual(await readProfile(db), { name: "Ola", preferences: { miasto: "Sopot" } });
});

test("poprawianie: wartość tekstowa, liczba i lista wracają w swoim kształcie", async () => {
  const { db } = seeded();
  await saveProfile(db, { fakty: { miasto: "Gdynia", poziom_absurdu: "3", nietykalne: "rodzina, zdrowie , praca" } });
  assert.deepEqual((await loadProfile(db)).preferences, {
    miasto: "Gdynia",
    ulubione_jedzenie: "pierogi",
    poziom_absurdu: 3,
    nietykalne: ["rodzina", "zdrowie", "praca"],
  });
});

test("poprawianie: niepoprawna liczba nie psuje profilu, a dane wrażliwe są odrzucane także z formularza", async () => {
  const { db } = seeded();
  const bad = await saveProfile(db, { fakty: { poziom_absurdu: "dużo" } });
  assert.deepEqual(bad.zapisano, {});
  assert.equal(bad.odrzucone[0].klucz, "poziom_absurdu");
  assert.equal((await loadProfile(db)).preferences.poziom_absurdu, 4, "stara wartość zostaje");

  const tooHigh = await saveProfile(db, { fakty: { poziom_absurdu: "9" } });
  assert.deepEqual(tooHigh.zapisano, {});

  const sensitive = await saveProfile(db, { fakty: { miasto: "mój pesel to 90010112345" } });
  assert.deepEqual(sensitive.zapisano, {});
  assert.equal((await loadProfile(db)).preferences.miasto, "Gdańsk");
});

test("zepsuty poziom absurdu z bazy: widać go na stronie i da się poprawić albo usunąć", async () => {
  const { db, tables } = seeded();
  tables.user_profiles[0].preferences = { miasto: "Gdańsk", poziom_absurdu: "wysoki" };
  assert.equal((await readProfile(db)).preferences.poziom_absurdu, "wysoki"); // nie znika

  await saveProfile(db, { fakty: { poziom_absurdu: "2" } });
  assert.equal((await readProfile(db)).preferences.poziom_absurdu, 2);

  tables.user_profiles[0].preferences = { poziom_absurdu: "wysoki" };
  assert.equal(await removeProfileEntry(db, { klucz: "poziom_absurdu" }), true);
  assert.deepEqual((await readProfile(db)).preferences, {});
});

test("usuwanie i zapis naraz: nic się nie gubi i nie ma drugiego wiersza", async () => {
  const { db, tables } = seeded();
  await Promise.all([
    removeProfileEntry(db, { klucz: "miasto" }),
    saveProfile(db, { fakty: { styl_odpowiedzi: "krótko" } }),
    saveProfile(db, { imie: "Jakub" }),
  ]);
  assert.equal(tables.user_profiles.length, 1);
  const profile = await loadProfile(db);
  assert.equal(profile.name, "Jakub");
  assert.equal(profile.preferences.miasto, undefined);
  assert.equal(profile.preferences.styl_odpowiedzi, "krótko");
  assert.equal(profile.preferences.ulubione_jedzenie, "pierogi");
});

test("odczyt dla strony /profile zgłasza błąd bazy zamiast pokazać pusty profil", async () => {
  const broken = {
    from: () => ({
      select: () => ({ order: () => ({ limit: () => ({ maybeSingle: async () => ({ data: null, error: new Error("baza leży") }) }) }) }),
    }),
  } as never;
  await assert.rejects(readProfile(broken), /baza leży/);
  assert.deepEqual(await loadProfile(broken), { name: null, preferences: {}, unavailable: true }); // czat działa dalej bez profilu
});

test("instrukcja agenta: imię tylko w polu imie, jedna wersja, odpowiedź na pytanie o zwracanie się", () => {
  assert.match(AGENT_INSTRUCTIONS, /Imię zapisuj tylko w polu imie, nigdy jako fakt/);
  assert.match(AGENT_INSTRUCTIONS, /zastępuje stare/);
  assert.match(AGENT_INSTRUCTIONS, /poprzednieImie/);
  assert.match(AGENT_INSTRUCTIONS, /pyta, jak ma się do niego zwracać/);
});

test("imię: podkreślenia są dozwolone (np. „kuba_test”), ale imię nadal zaczyna się od litery", async () => {
  const { db } = createFakeDb();
  const saved = await saveProfile(db, { imie: "kuba_test" });
  assert.equal(saved.imie, "kuba_test");
  assert.equal((await loadProfile(db)).name, "kuba_test");
  const rejected = await saveProfile(db, { imie: "_kuba" });
  assert.equal(rejected.imie, undefined, "na początku musi być litera");
  assert.match(rejected.odrzucone[0]?.powod ?? "", /nie wygląda na imię/);
});
