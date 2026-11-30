// Mapa rozmowy przy suwaku: znaczniki proporcjonalne do rozmowy, ramka widoku, próg pokazywania, podpowiedzi, podpięcie i style.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { ALL_MESSAGES_SELECTOR, MESSAGE_ID_ATTRIBUTE, MIN_MESSAGES, MIN_OVERFLOW, buildMarks, jumpTop, markLabel, messageSelector, sameMarks, showMap, viewport, type MapItem } from "../lib/chat-map.ts";
import { PIN_MARGIN } from "../lib/pin-scroll.ts";

const item = (over: Partial<MapItem> = {}): MapItem => ({ id: "m", role: "assistant", top: 0, height: 100, tools: 0, image: false, label: "AGENT: Cześć", ...over });

test("znaczniki: pozycja i wysokość jako ułamki całej treści, rola i narzędzia przeniesione, wszystko w zakresie 0–1", () => {
  const marks = buildMarks(
    [item({ id: "a", role: "user", top: 0, height: 100 }), item({ id: "b", top: 100, height: 300, tools: 2 }), item({ id: "c", role: "user", top: 400, height: 600, image: true })],
    1000,
  );
  assert.deepEqual(marks.map(({ id, top, height }) => [id, top, height]), [["a", 0, 0.1], ["b", 0.1, 0.3], ["c", 0.4, 0.6]]);
  assert.deepEqual(marks.map((mark) => [mark.role, mark.tools, mark.image]), [["user", false, false], ["assistant", true, false], ["user", false, true]]);
});

test("znaczniki: wiadomość wystająca poza treść jest przycięta, ujemne i zerowe wymiary nie psują, pusta treść to brak znaczników", () => {
  const [mark] = buildMarks([item({ top: 900, height: 400 })], 1000);
  assert.equal(mark.top, 0.9);
  assert.ok(Math.abs(mark.height - 0.1) < 1e-9, "wysokość nie wychodzi poza koniec treści");
  const [negative] = buildMarks([item({ top: -50, height: 100 })], 1000);
  assert.equal(negative.top, 0);
  assert.deepEqual(buildMarks([item()], 0), []);
  assert.deepEqual(buildMarks([], 1000), []);
});

test("ramka widoku: gdzie w całej rozmowie jest okno, przycięta do treści (także w odstępie na końcu)", () => {
  assert.deepEqual(viewport(0, 500, 2000), { top: 0, height: 0.25 });
  assert.deepEqual(viewport(500, 500, 2000), { top: 0.25, height: 0.25 });
  assert.deepEqual(viewport(1500, 500, 2000), { top: 0.75, height: 0.25 });
  const inSpacer = viewport(1900, 500, 2000);
  assert.ok(inSpacer.top + inSpacer.height <= 1, "ramka nie wystaje poza mapę");
  assert.deepEqual(viewport(100, 500, 300), { top: 0.3333333333333333, height: 0.6666666666666667 }, "okno wyższe niż treść jest przycięte");
  assert.deepEqual(viewport(0, 500, 0), { top: 0, height: 1 });
});

test("próg pokazywania: dopiero w dłuższej rozmowie (kilka wiadomości i treść wyraźnie wyższa niż okno)", () => {
  assert.equal(MIN_MESSAGES, 4);
  assert.equal(showMap(2000, 500, MIN_MESSAGES), true);
  assert.equal(showMap(2000, 500, MIN_MESSAGES - 1), false, "za mało wiadomości");
  assert.equal(showMap(700, 500, 10), false, "treść prawie mieści się w oknie");
  assert.equal(showMap(500 * MIN_OVERFLOW, 500, 10), false, "dokładnie próg to jeszcze nie");
  assert.equal(showMap(500 * MIN_OVERFLOW + 1, 500, 10), true);
  assert.equal(showMap(0, 0, 10), false, "ukryta zakładka (okno ma wysokość 0)");
});

test("podpowiedź: kto i początek treści; odpowiedź agenta bez pól formatu, długie przycięte, zdjęcie bez tekstu to [obraz]", () => {
  assert.equal(markLabel("user", "  Ile kosztuje   konsultacja? ", false), "USER: Ile kosztuje konsultacja?");
  assert.equal(markLabel("assistant", "Kategoria: sales\nSzkic: Konsultacja kosztuje 150 zł.\nDo sprawdzenia: brak; needs_review = false", false), "AGENT: Konsultacja kosztuje 150 zł.");
  assert.equal(markLabel("assistant", "Zwykła odpowiedź.", false), "AGENT: Zwykła odpowiedź.");
  const long = markLabel("user", "a".repeat(100), false);
  assert.equal(long.length, "USER: ".length + 60);
  assert.ok(long.endsWith("…"));
  assert.equal(markLabel("user", "", true), "USER: [obraz]");
  assert.equal(markLabel("assistant", "", false), "AGENT");
});

test("skok: wiadomość przy górnej krawędzi z tym samym odstępem co przypięte pytanie, nigdy ujemnie", () => {
  assert.equal(jumpTop(700), 700 - PIN_MARGIN);
  assert.equal(jumpTop(2), 0);
  assert.equal(jumpTop(0), 0);
});

test("komponent: pomiar offsetTop bez odstępu na końcu, najwyżej raz na klatkę, sprzątanie nasłuchu, mapa tylko dla myszy (aria-hidden, bez tabulatora)", () => {
  const map = read("app/chat-map.tsx");
  assert.match(map, /top: node\.offsetTop,\s*height: node\.offsetHeight,/);
  assert.match(map, /const content = box\.scrollHeight - \(spacerRef\.current\?\.offsetHeight \?\? 0\);/, "odstęp dostajemy jako ref od czatu, bez szukania po nazwie klasy");
  assert.match(map, /cancelAnimationFrame\(heavyFrame\.current\);\s*heavyFrame\.current = requestAnimationFrame\(measureAll\);/);
  assert.match(map, /cancelAnimationFrame\(lightFrame\.current\);\s*lightFrame\.current = requestAnimationFrame\(measureView\);/);
  assert.match(map, /box\.addEventListener\("scroll", scheduleView, \{ passive: true \}\);/, "przewijanie uruchamia tylko lekki pomiar");
  assert.match(map, /setMarks\(\(prev\) => \(prev && sameMarks\(prev, next\) \? prev : next\)\);/);
  assert.match(map, /box\.removeEventListener\("scroll", scheduleView\);[\s\S]*observer\.disconnect\(\);/);
  assert.match(map, /<div className="chat-map" aria-hidden="true">/);
  assert.match(map, /tabIndex=\{-1\}/);
  assert.match(map, /behavior: motionDisabled\(\) \? "auto" : "smooth"/, "bez ruchu skok zamiast płynnego przewijania");
  assert.match(map, /if \(!marks\) return null;/);
});

test("czat: mapa leży obok okna rozmowy (nie w przewijanej treści), a wiadomości mają znaczniki do pomiaru", () => {
  const chat = read("app/chat.tsx");
  assert.match(chat, /<div className="chat-wrap">\s*<div\s*ref=\{chatBoxRef\}\s*className="panel chat-box"/);
  assert.match(chat, /<\/div>\s*<ChatMap boxRef=\{chatBoxRef\} spacerRef=\{spacerRef\} messages=\{messages\} \/>\s*<\/div>/);
  assert.match(chat, /data-message-id=\{message\.id\}/);
});

test("style: pasek z lewej strony suwaka, znaczniki rozróżnialne kolorem, obrysem i kształtem, ukryty na wąskim ekranie, zapas w oknie", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\.chat-wrap \{[^}]*position: relative;/);
  assert.match(css, /\.chat-wrap \.chat-box \{\s*padding-right: var\(--map-gutter\);/);
  assert.match(css, /\.chat-wrap \{[^}]*--map-gutter: 26px;[^}]*--map-right: 22px;/);
  assert.match(css, /\.chat-map \{[^}]*position: absolute;[^}]*right: var\(--map-right\);[^}]*width: 8px;[^}]*pointer-events: none;/);
  assert.match(css, /\.chat-map-mark \{[^}]*min-height: 3px;[^}]*pointer-events: auto;[^}]*background: var\(--ion\);/);
  assert.match(css, /\.chat-map-mark\[data-role="user"\] \{\s*background: var\(--plasma\);/);
  assert.match(css, /\.chat-map-mark\[data-tools="true"\] \{\s*outline: 1px solid var\(--solar\);/, "narzędzia: obrys, nie tylko kolor");
  assert.match(css, /\.chat-map-mark\[data-image="true"\] \{\s*border-radius: 0;/, "obraz: kształt");
  assert.match(css, /@media \(max-width: 700px\) \{\s*\.chat-map \{\s*display: none;\s*\}\s*\.chat-wrap \.chat-box \{\s*padding-right: 4px;/);
  assert.ok(!/\.chat-map[^{]*\{[^}]*animation/.test(css), "mapa nie ma animacji");
  assert.ok(!/\.chat-box::(before|after)/.test(css), "okno rozmowy dalej bez pseudoelementów");
});

test("selektory wiadomości: jedno źródło dla czatu i mapy, zgodne ze znacznikiem w JSX", () => {
  assert.equal(MESSAGE_ID_ATTRIBUTE, "data-message-id");
  assert.equal(ALL_MESSAGES_SELECTOR, "[data-message-id]");
  assert.equal(messageSelector("abc"), '[data-message-id="abc"]');
  assert.match(read("app/chat.tsx"), new RegExp(`${MESSAGE_ID_ATTRIBUTE}=\\{message\\.id\\}`));
  for (const file of ["app/chat.tsx", "app/chat-map.tsx"]) assert.doesNotMatch(read(file), /querySelector[^;]*\[data-message-id/, `${file} używa wspólnych selektorów`);
});

test("sameMarks: te same znaczniki to ta sama lista (bez renderu), każda różnica ją odróżnia", () => {
  const a = buildMarks([item({ id: "a" }), item({ id: "b", top: 100 })], 1000);
  assert.equal(sameMarks(a, buildMarks([item({ id: "a" }), item({ id: "b", top: 100 })], 1000)), true);
  assert.equal(sameMarks(a, buildMarks([item({ id: "a" })], 1000)), false, "inna liczba");
  assert.equal(sameMarks(a, buildMarks([item({ id: "a" }), item({ id: "b", top: 200 })], 1000)), false, "inna pozycja");
  assert.equal(sameMarks(a, buildMarks([item({ id: "a" }), item({ id: "b", top: 100, label: "inna" })], 1000)), false, "inna podpowiedź");
});
