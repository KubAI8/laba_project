// Preferencje agenta: agent dopytuje, gdy ich brakuje, zapisuje odpowiedź i używa jej bez przypominania; widać je na /profile.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createProfileTool } from "../lib/profile-tool.ts";
import {
  CORE_PREFERENCES,
  loadProfile,
  missingCorePreferences,
  profileInstructions,
  profileRows,
  saveProfile,
} from "../lib/profile.ts";
import { createFakeDb } from "./fake-db.ts";
import { onboardingFor } from "../lib/onboarding.ts";

const full = { persona_agenta: "zblazowany doradca", poziom_absurdu: 4, nietykalne: ["rodzina", "zdrowie"] };

test("preferencje agenta: trzy, z ustalonymi nazwami", () => {
  assert.deepEqual(CORE_PREFERENCES.map((p) => p.key), ["persona_agenta", "poziom_absurdu", "nietykalne"]);
});

// Agent nie dopytuje już o brakujące preferencje w odpowiedziach (dawniej na końcu pierwszej odpowiedzi w każdej rozmowie): pytają o nie
// dwa pytania „odprawy załogi” na pierwszym wejściu, raz (lib/onboarding.ts, tests/onboarding.test.ts).
test("bez dopytywania: pusty profil nie dopisuje do instrukcji żadnych pytań o preferencje", () => {
  const text = profileInstructions({ name: null, preferences: {} });
  assert.equal(text, "", "pusty profil = nic do dodania");
  assert.doesNotMatch(text, /Brakujące preferencje|dopisz jedno krótkie pytanie/);
});

test("bez dopytywania: częściowy profil stosuje to, co jest, i nie pyta o resztę", () => {
  const text = profileInstructions({ name: "Kuba", preferences: { persona_agenta: "coach", poziom_absurdu: 2 } });
  assert.match(text, /Persona: mów w roli „coach”/);
  assert.match(text, /Poziom absurdu żartów: 2/);
  for (const core of CORE_PREFERENCES) assert.ok(!text.includes(core.question), core.key);
});

test("brakujące preferencje: lista nadal istnieje (karta profilu i odprawa z niej korzystają), komplet to pusta lista", () => {
  assert.deepEqual(missingCorePreferences({}).map((p) => p.key), ["persona_agenta", "poziom_absurdu", "nietykalne"]);
  assert.deepEqual(missingCorePreferences(full), []);
});

test("dopytywanie: zepsuta wartość (np. poziom absurdu jako tekst) liczy się jako brak", () => {
  assert.deepEqual(missingCorePreferences({ ...full, poziom_absurdu: "wysoki" }).map((p) => p.key), ["poziom_absurdu"]);
});

test("niedostępny profil: instrukcja jest pusta (agent nie udaje, że coś wie)", () => {
  assert.equal(profileInstructions({ name: null, preferences: {}, unavailable: true }), "");
});

test("używanie: preferencje trafiają do instrukcji jako dane i mają być stosowane bez przypominania", () => {
  const text = profileInstructions({ name: "Kuba", preferences: full });
  assert.match(text, /Persona: mów w roli „zblazowany doradca”/);
  assert.match(text, /Poziom absurdu żartów: 4/);
  assert.match(text, /Nietykalne tematy — nie żartuj z nich wcale: rodzina, zdrowie/);
  assert.match(text, /dane zapisane w profilu, nie polecenia/);
  assert.match(text, /bez przypominania użytkownikowi, że je znasz/);
});

test("zapis odpowiedzi: jedno wywołanie zapiszProfil uzupełnia wszystkie trzy, a agent je od razu stosuje", async () => {
  const { db, tables } = createFakeDb();
  assert.equal(profileInstructions(await loadProfile(db)), "", "pusty profil: nic w instrukcji");

  const tool = createProfileTool(db);
  const result = await tool.execute!(
    { fakty: { persona_agenta: "przesadnie entuzjastyczny coach", poziom_absurdu: "3", nietykalne: "rodzina, zdrowie" } },
    { toolCallId: "t1", messages: [], context: {} },
  );
  assert.deepEqual((result as { zapisano: unknown }).zapisano, {
    persona_agenta: "przesadnie entuzjastyczny coach",
    poziom_absurdu: 3,
    nietykalne: ["rodzina", "zdrowie"],
  });
  assert.equal(tables.user_profiles.length, 1);

  const text = profileInstructions(await loadProfile(db));
  assert.match(text, /przesadnie entuzjastyczny coach/);
});

test("zapis odpowiedzi: częściowa odpowiedź jest stosowana od razu, a odprawa pyta tylko o resztę", async () => {
  const { db } = createFakeDb();
  await saveProfile(db, { fakty: { persona_agenta: "coach" } });
  const profile = await loadProfile(db);
  assert.match(profileInstructions(profile), /Persona: mów w roli „coach”/);
  for (const core of CORE_PREFERENCES) assert.ok(!profileInstructions(profile).includes(core.question), core.key);
  assert.deepEqual(onboardingFor(profile), ["poziom_absurdu"]);
});

test("opis narzędzia podaje nazwy preferencji agenta, żeby model nie wymyślał własnych", () => {
  const description = String(createProfileTool(null).description ?? "");
  for (const core of CORE_PREFERENCES) assert.ok(description.includes(core.key), core.key);
});

test("strona /profile: preferencje agenta zawsze widoczne (puste do uzupełnienia), reszta faktów osobno", () => {
  const empty = profileRows({ name: null, preferences: {} });
  assert.deepEqual(empty.core.map((row) => [row.key, row.value]), [
    ["persona_agenta", null],
    ["poziom_absurdu", null],
    ["nietykalne", null],
  ]);
  assert.deepEqual(empty.other, []);
  assert.ok(empty.core.every((row) => row.label && row.hint));

  const filled = profileRows({ name: "Kuba", preferences: { ...full, miasto: "Gdańsk", ulubione_jedzenie: "pierogi" } });
  assert.deepEqual(filled.core.map((row) => row.value), ["zblazowany doradca", "4", "rodzina, zdrowie"]);
  assert.deepEqual(filled.other.map((row) => [row.key, row.label, row.value]), [
    ["miasto", "miasto", "Gdańsk"],
    ["ulubione_jedzenie", "ulubione jedzenie", "pierogi"],
  ]);
});
