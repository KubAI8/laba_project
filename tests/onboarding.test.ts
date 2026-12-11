// „Odprawa załogi”: agent wita się jednym zdaniem o tym, w czym pomaga, i zadaje dwa pytania ważne w tym temacie. Odpowiedzi zapisują się
// w profilu TEJ osoby, a przy kolejnych wejściach agent już nie pyta. Do tego próbka głosu po każdym kliknięciu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { loadProfile, profileInstructions, saveProfile } from "../lib/profile.ts";
import {
  LEVEL_LABELS,
  LEVEL_MAX,
  LEVEL_MIN,
  ONBOARDING_KEYS,
  PERSONA_OPTIONS,
  SKIP_DEFAULTS,
  answersFrom,
  onboardingFor,
  onboardingGreeting,
  voiceSample,
} from "../lib/onboarding.ts";
import { createFakeDb } from "./fake-db.ts";

test("dwa pytania, o konkretne preferencje agenta (rola i poziom absurdu), w tej kolejności", () => {
  assert.deepEqual(ONBOARDING_KEYS, ["persona_agenta", "poziom_absurdu"]);
});

test("nowa osoba (pusty profil) dostaje oba pytania", () => {
  assert.deepEqual(onboardingFor({ name: null, preferences: {} }), ["persona_agenta", "poziom_absurdu"]);
});

test("pytamy tylko o to, na co nie ma odpowiedzi; komplet odpowiedzi = nie pytamy wcale", () => {
  assert.deepEqual(onboardingFor({ name: "Kuba", preferences: { persona_agenta: "coach" } }), ["poziom_absurdu"]);
  assert.deepEqual(onboardingFor({ name: "Kuba", preferences: { poziom_absurdu: 4 } }), ["persona_agenta"]);
  assert.equal(onboardingFor({ name: "Kuba", preferences: { persona_agenta: "coach", poziom_absurdu: 4 } }), null);
});

test("„nietykalne tematy” nie wchodzą do odprawy: to trzecia preferencja, do uzupełnienia na /profile, a brak jej nie wywołuje pytań", () => {
  assert.equal(onboardingFor({ name: null, preferences: { persona_agenta: "coach", poziom_absurdu: 2 } }), null);
});

test("zepsuta wartość (poziom absurdu jako tekst wpisany w bazie) liczy się jako brak odpowiedzi", () => {
  assert.deepEqual(onboardingFor({ name: null, preferences: { persona_agenta: "coach", poziom_absurdu: "wysoki" } }), ["poziom_absurdu"]);
});

test("gdy profilu nie udało się wczytać, nie pytamy (i tak nie dałoby się zapisać odpowiedzi)", () => {
  assert.equal(onboardingFor({ name: null, preferences: {}, unavailable: true }), null);
});

test("powitanie: jedno zdanie o tym, w czym agent pomaga, imię gdy jest, i zapowiedź dwóch pytań", () => {
  const named = onboardingGreeting("Kuba");
  assert.match(named, /^Cześć, Kuba\. /);
  assert.match(onboardingGreeting(null), /^Cześć\. /);
  for (const topic of ["Plan Tygodnia", "trzema najważniejszymi", "godziny pracy", "stałe terminy"]) assert.ok(named.includes(topic), topic);
  assert.doesNotMatch(named, /!|wycen|regulamin|kosmiczn/, "spokojnie i bez dawnej roli firmowej");
  assert.match(named, /Dwa szybkie pytania/);
  assert.equal((named.match(/\?/g) ?? []).length, 0, "pytania zadaje karta, nie samo powitanie");
  assert.doesNotMatch(named, /Studio Nova/, "bez nazwy firmy: to była pozostałość, o którą pytał użytkownik");
});

test("odpowiedzi do kliknięcia: cztery role i pięć poziomów absurdu z opisami", () => {
  assert.equal(PERSONA_OPTIONS.length, 4);
  assert.equal(new Set(PERSONA_OPTIONS.map((option) => option.value)).size, 4);
  const levels = Array.from({ length: LEVEL_MAX - LEVEL_MIN + 1 }, (_, i) => LEVEL_MIN + i);
  assert.deepEqual(levels, [1, 2, 3, 4, 5]);
  for (const level of levels) assert.ok(LEVEL_LABELS[level], `opis poziomu ${level}`);
});

test("próbka głosu: każda rola ma własną, a poziom absurdu dokłada coraz więcej kosmosu", () => {
  const samples = PERSONA_OPTIONS.map((option) => voiceSample(option.value, null));
  assert.equal(new Set(samples).size, PERSONA_OPTIONS.length, "różne próbki dla różnych ról");
  const role = PERSONA_OPTIONS[0].value;
  const low = voiceSample(role, 1);
  const mid = voiceSample(role, 3);
  const high = voiceSample(role, 5);
  assert.equal(low, voiceSample(role, 2), "poziomy 1–2 bez dodatków");
  assert.ok(mid.length > low.length && high.length > mid.length, "im wyższy poziom, tym dłuższa próbka");
  assert.match(high, /na orbitę/);
  for (const option of PERSONA_OPTIONS) assert.doesNotMatch(voiceSample(option.value, 5), /!/, "próbki bez wykrzykników");
});

test("własna rola: próbka mówi, że fakty i liczby zostają dokładne; bez roli neutralna", () => {
  assert.match(voiceSample("pirat-księgowy", 3), /„pirat-księgowy”, ale dni, terminy i liczby zawsze podam dokładnie/);
  assert.match(voiceSample(null, 5), /domyślnym głosem/);
});

test("odpowiedzi z profilu do próbki: tylko poprawne kształty", () => {
  assert.deepEqual(answersFrom({ persona_agenta: "coach", poziom_absurdu: 4 }), { persona: "coach", level: 4 });
  assert.deepEqual(answersFrom({ poziom_absurdu: "wysoki" }), { persona: null, level: null });
});

test("„Pomiń” zapisuje neutralne, widoczne w profilu wartości, które kończą odprawę", async () => {
  assert.equal(SKIP_DEFAULTS.persona_agenta, "rzeczowy doradca");
  assert.equal(SKIP_DEFAULTS.poziom_absurdu, 2);
  const { db } = createFakeDb();
  await saveProfile(db, { fakty: { persona_agenta: SKIP_DEFAULTS.persona_agenta } });
  await saveProfile(db, { fakty: { poziom_absurdu: String(SKIP_DEFAULTS.poziom_absurdu) } });
  assert.equal(onboardingFor(await loadProfile(db)), null);
});

test("cała ścieżka: nowa osoba → odpowiedź na pytanie 1 → odpowiedź na pytanie 2 → przy następnym wejściu agent już nie pyta", async () => {
  const { db, tables } = createFakeDb();
  assert.deepEqual(onboardingFor(await loadProfile(db)), ["persona_agenta", "poziom_absurdu"], "pierwsze wejście: dwa pytania");

  // Kliknięcie roli (PATCH /api/profile → saveProfile z jednym faktem).
  await saveProfile(db, { fakty: { persona_agenta: PERSONA_OPTIONS[2].value } });
  assert.deepEqual(onboardingFor(await loadProfile(db)), ["poziom_absurdu"], "po pierwszej odpowiedzi zostaje jedno pytanie");

  // Kliknięcie poziomu absurdu (przychodzi jako tekst „4”, w profilu ląduje liczba).
  await saveProfile(db, { fakty: { poziom_absurdu: "4" } });
  const profile = await loadProfile(db);
  assert.equal(onboardingFor(profile), null, "kolejne wejście: agent już nie pyta");
  assert.equal(profile.preferences.poziom_absurdu, 4);
  assert.equal(tables.user_profiles.length, 1, "jeden wiersz profilu na osobę");

  // Zapisane odpowiedzi agent stosuje od razu w odpowiedziach.
  const instructions = profileInstructions(profile);
  assert.match(instructions, /Persona: mów w roli „kapitan statku kosmicznego”/);
  assert.match(instructions, /Poziom absurdu żartów: 4/);
});

test("podpięcie: serwer decyduje z profilu zalogowanej osoby, karta jest w pustym czacie zamiast zwykłego powitania, zapis idzie przez /api/profile", () => {
  const page = read("app/page.tsx");
  assert.match(page, /const onboardingSteps = onboardingFor\(profile\);/);
  assert.match(page, /answers: answersFrom\(profile\.preferences\)/);
  assert.match(page, /onboarding=\{onboarding\}/);

  const chat = read("app/chat.tsx");
  assert.match(chat, /\{onboarding \? \(\s*<OnboardingCard steps=\{onboarding\.steps\} name=\{profileName\} initial=\{onboarding\.answers\} \/>\s*\) : \(\s*<p className="empty">\{greetingText\(profileName\)\}<\/p>\s*\)\}/);
  assert.match(chat, /<StarterCards onPick=\{pickStarter\} disabled=\{isBusy\} \/>/, "holo-karty zostają");

  const card = read("app/onboarding-card.tsx");
  assert.match(card, /fetch\("\/api\/profile", \{\s*method: "PATCH"/);
  assert.match(card, /JSON\.stringify\(\{ klucz, wartosc: String\(wartosc\) \}\)/);
  assert.doesNotMatch(card, /user_id|userId/, "przeglądarka nie podaje, czyj to profil");
  assert.match(card, /className="login-status" data-access="failed" role="status"/, "błąd w tej samej pigułce co na logowaniu");
  assert.match(card, /className="login-status" data-access="granted" role="status"/);
  assert.match(card, /Pomiń \(ustawię domyślnie\)/);
});

test("agent nie dopytuje już w odpowiedziach (stary mechanizm zastąpiony odprawą)", () => {
  const profile = read("lib/profile.ts").split("\n").filter((line) => !line.trim().startsWith("//")).join("\n");
  assert.doesNotMatch(profile, /Brakujące preferencje użytkownika/);
  assert.doesNotMatch(profile, /dopisz jedno krótkie pytanie/);
});
