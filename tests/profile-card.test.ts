// Karta tożsamości agenta na stronie profilu: liczona z prawdziwego profilu, podpięcie i style.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { STATUS_LABELS, identityCard } from "../lib/profile-card.ts";

const full = { name: "Kuba", preferences: { persona_agenta: "zblazowany doradca", poziom_absurdu: 4, nietykalne: ["polityka", "religia"], ulubione_jedzenie: "pierogi" } };

test("pełny profil: inicjał, imię, persona, poziom absurdu, liczba innych faktów i komplet miejsc", () => {
  assert.deepEqual(identityCard(full), {
    initial: "K",
    name: "Kuba",
    persona: "zblazowany doradca",
    absurd: 4,
    facts: 1,
    slots: [true, true, true, true],
    set: 4,
    total: 4,
    status: "complete",
  });
});

test("pusty profil: znak zapytania, brak wartości, wszystkie miejsca puste i status „pusta”", () => {
  assert.deepEqual(identityCard({ name: null, preferences: {} }), {
    initial: "?",
    name: null,
    persona: null,
    absurd: null,
    facts: 0,
    slots: [false, false, false, false],
    set: 0,
    total: 4,
    status: "empty",
  });
});

test("częściowy profil: samo imię albo same fakty to jeszcze nie „pusta”, ale też nie „aktywna”", () => {
  assert.equal(identityCard({ name: "Ola", preferences: {} }).status, "partial");
  assert.equal(identityCard({ name: null, preferences: { ulubione_jedzenie: "pierogi" } }).status, "partial");
  const onlyName = identityCard({ name: "Ola", preferences: {} });
  assert.deepEqual([onlyName.set, onlyName.total, onlyName.slots], [1, 4, [true, false, false, false]]);
  assert.equal(identityCard({ name: null, preferences: { persona_agenta: "coach" } }).set, 1);
});

test("poziom absurdu: tylko liczba, zaokrąglona i ograniczona do 1–5; tekst i śmieci to brak", () => {
  const level = (value: unknown) => identityCard({ name: null, preferences: { poziom_absurdu: value as never } }).absurd;
  assert.deepEqual([level(1), level(3), level(5), level(0), level(9), level(2.6), level(-4)], [1, 3, 5, 1, 5, 3, 1]);
  assert.equal(level("cztery"), null);
  assert.equal(level(Number.NaN), null);
  assert.equal(level(undefined), null);
});

test("miejsca „ustawione” liczą się tak jak dla agenta: persona to tekst, poziom absurdu to liczba, nietykalne to lista albo tekst", () => {
  const card = identityCard({ name: "Ola", preferences: { persona_agenta: 5 as never, poziom_absurdu: "wysoki" as never, nietykalne: [] } });
  assert.deepEqual(card.slots, [true, false, false, true], "zły kształt persony i poziomu = nieustawione; pusta lista nietykalnych to ustawiona");
  assert.equal(card.persona, null, "persona, która nie jest tekstem, nie jest pokazywana");
});

test("imię: spacje obcięte, polskie znaki i pusty ciąg obsłużone, inicjał wielką literą", () => {
  assert.equal(identityCard({ name: "  łukasz ", preferences: {} }).initial, "Ł");
  assert.equal(identityCard({ name: "  łukasz ", preferences: {} }).name, "łukasz");
  assert.deepEqual([identityCard({ name: "   ", preferences: {} }).initial, identityCard({ name: "", preferences: {} }).name], ["?", null]);
  assert.equal(identityCard({ name: "😀 Ola", preferences: {} }).initial.length, 2, "pierwszy znak Unicode, nie połowa pary zastępczej");
});

test("etykiety statusu: każdy stan ma słowo (status nie opiera się na samym kolorze)", () => {
  assert.deepEqual(STATUS_LABELS, { empty: "pusta", partial: "częściowa", complete: "aktywna" });
});

test("strona: karta nad edytowalnymi listami, z tego samego profilu; stan błędu bez karty; edytor bez zmian", () => {
  const page = read("app/profile/page.tsx");
  assert.match(page, /<ProfileCard card=\{identityCard\(profile\)\} \/>\s*<ProfileEditor name=\{profile\.name\} core=\{core\} other=\{other\} \/>/);
  assert.match(page, /\{failed \? \(\s*<p className="empty">Nie udało się wczytać profilu — brak połączenia z bazą\./);
  const component = read("app/profile-card.tsx");
  assert.match(component, /<section className="id-card" aria-label="Karta pamięci agenta">/);
  assert.match(component, /<p className="id-card-status" data-status=\{card\.status\}>\s*Pamięć: \{STATUS_LABELS\[card\.status\]\}/);
  assert.match(component, /role="img" aria-label=\{`Poziom absurdu \$\{card\.absurd\} z 5`\}/);
  assert.match(component, /role="img" aria-label=\{`Kompletność profilu: \$\{card\.set\} z \$\{card\.total\}`\}/);
  assert.doesNotMatch(component, /"use client"/, "karta nie potrzebuje stanu — może być komponentem serwerowym");
});

test("style: inicjał w pierścieniu, status ze słowem i obrysem, mierniki z segmentami różniącymi się też wysokością, teksty z tokenów", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\.id-card \{\s*display: grid;\s*grid-template-columns: auto minmax\(0, 1fr\);/);
  const block = (selector: string) => css.match(new RegExp(`${selector.replace(/[.[\]]/g, "\\$&")} \\{([^}]*)\\}`))?.[1] ?? "";
  assert.match(block(".id-card-avatar"), /border-radius: 50%;/);
  assert.match(block(".id-card-avatar"), /color: var\(--text\);/);
  assert.match(block(".id-card-status"), /color: var\(--text\);/);
  assert.match(block(".id-card-status"), /border: 1px solid var\(--ion\);/);
  assert.match(css, /\.id-card-status\[data-status="partial"\] \{\s*border-color: var\(--warn\);/);
  assert.match(css, /\.id-card-name \{[^}]*color: var\(--text\);/);
  assert.match(css, /\.id-card-kicker \{[^}]*color: var\(--muted\);/);
  assert.match(css, /\.id-meter i\.on \{\s*height: 8px;/, "zapalony segment jest też wyższy, nie tylko jaśniejszy");
  assert.match(read("app/profile-card.tsx"), /style=\{\{ height: 6 \+ step \* 2 \}\}/, "słupki miernika rosną z poziomem");
  assert.ok(!/\.id-(card|gauge|meter)[^{]*\{[^}]*animation/.test(css), "karta bez animacji");
});
