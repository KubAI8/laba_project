// Odpowiedź jako raport systemu: rozkład formatu „Kategoria / Szkic / Do sprawdzenia” na części do wyświetlenia.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { parseAnswer, parseReview, splitInline } from "../lib/answer-format.ts";
import { DECODE_GLYPHS, DECODE_LENGTH, scramble, splitDecodeTail } from "../lib/decode.ts";


test("pełna odpowiedź: kategoria osobno, szkic bez etykiety, status z needs_review", () => {
  const parsed = parseAnswer(
    "Kategoria: general\nSzkic: Cześć Kuba! *mruga* Napisz śmiało.\nDo sprawdzenia: doprecyzowanie wiadomości przez klienta; needs_review = false.",
  );
  assert.equal(parsed.category, "general");
  assert.deepEqual(parsed.lines, [{ kind: "text", text: "Cześć Kuba! *mruga* Napisz śmiało." }]);
  assert.deepEqual(parsed.review, { note: "doprecyzowanie wiadomości przez klienta", needsReview: false });
});

test("szkic w kilku liniach, linia źródła rozpoznana, ozdobniki markdown przy etykietach ignorowane", () => {
  const parsed = parseAnswer(
    "**Kategoria:** sales\n**Szkic:** Sześć konsultacji to 1200 zł.\nRabat po potwierdzeniu.\n\nDo sprawdzenia: rabat; needs_review = true\n◈ Źródło: Cennik Studio Nova",
  );
  assert.equal(parsed.category, "sales");
  assert.deepEqual(parsed.lines, [
    { kind: "text", text: "Sześć konsultacji to 1200 zł." },
    { kind: "text", text: "Rabat po potwierdzeniu." },
    { kind: "text", text: "" },
    { kind: "source", text: "◈ Źródło: Cennik Studio Nova" },
  ]);
  assert.deepEqual(parsed.review, { note: "rabat", needsReview: true });
});

test("status: „brak” to brak notatki, brak flagi to needsReview = null", () => {
  assert.deepEqual(parseReview(" brak; needs_review = false."), { note: null, needsReview: false });
  assert.deepEqual(parseReview("cena dla grupy"), { note: "cena dla grupy", needsReview: null });
  assert.deepEqual(parseReview("zakres; needs_review=TRUE"), { note: "zakres", needsReview: true });
});

test("linia źródła: obecny zapis „◈ Źródło:” i stary ze spinaczem (rozmowy zapisane przed zmianą sigili) są rozpoznawane", () => {
  assert.equal(parseAnswer("Tekst.\n◈ Źródło: Cennik").lines.at(-1)?.kind, "source");
  assert.equal(parseAnswer("Tekst.\n\u{1F4CE} Źródło: Cennik").lines.at(-1)?.kind, "source");
  assert.equal(parseAnswer("Tekst.\nŹródło: Cennik").lines.at(-1)?.kind, "text", "bez znacznika to zwykły tekst");
});

test("tekst bez formatu zostaje zwykłym tekstem; niepełny tekst w trakcie pisania też się rozkłada", () => {
  assert.deepEqual(parseAnswer("Zwykła odpowiedź.\nDruga linia."), {
    category: null,
    lines: [
      { kind: "text", text: "Zwykła odpowiedź." },
      { kind: "text", text: "Druga linia." },
    ],
    review: null,
  });
  assert.deepEqual(parseAnswer("Kategoria: gen"), { category: "gen", lines: [], review: null });
  assert.equal(parseAnswer("Kategoria: general\nSzkic: Cześć").lines[0].text, "Cześć");
});

test("didaskalia i pogrubienie: *x* → kursywa na boku, **x** → pogrubienie, samotna gwiazdka zostaje", () => {
  assert.deepEqual(splitInline("A *mruga* B **ważne** C"), [
    { kind: "plain", text: "A " },
    { kind: "aside", text: "mruga" },
    { kind: "plain", text: " B " },
    { kind: "bold", text: "ważne" },
    { kind: "plain", text: " C" },
  ]);
  assert.deepEqual(splitInline("5 * 3 = 15"), [{ kind: "plain", text: "5 * 3 = 15" }]);
});

test("czat: odpowiedzi agenta idą przez AnswerText, wiadomości użytkownika zostają zwykłym tekstem", () => {
  const chat = read("app/chat.tsx");
  assert.match(chat, /message\.role === "assistant" \? \([\s\S]{0,140}<AnswerText\s+key=\{i\}\s+text=\{part\.text\}/);
  const component = read("app/answer-text.tsx");
  assert.match(component, /review\.needsReview \? "Do weryfikacji" : "Bez weryfikacji"/);
  assert.match(component, /className="answer-aside"/);
  const css = read("app/nexus.css");
  assert.match(css, /\.answer-flag \{[^}]*color: var\(--text\);/, "tekst sygnału w kolorze tekstu (kontrast), kolor tylko na obrysie");
});

// ---- 2. tekst „dekodowany” ----
test("dekodowanie: czoło to ostatnie znaki, glify zastępują litery, odstępy zostają (układ nie skacze)", () => {
  assert.deepEqual(splitDecodeTail("abcdef", 4), { stable: "ab", tail: "cdef" });
  assert.deepEqual(splitDecodeTail("abc", 4), { stable: "", tail: "abc" }, "krótszy tekst w całości dekodowany");
  assert.equal(splitDecodeTail("x".repeat(40)).tail.length, DECODE_LENGTH);
  const out = scramble("ab c\nd", () => 0);
  assert.equal(out, `${DECODE_GLYPHS[0]}${DECODE_GLYPHS[0]} ${DECODE_GLYPHS[0]}\n${DECODE_GLYPHS[0]}`);
  assert.equal([...scramble("Zażółć", () => 0.999)].length, 6, "polskie znaki: jeden glif na znak");
});

test("dekodowanie: tylko odpowiedź, która właśnie się pisze, bez ruchu przy reduced motion, prawdziwy tekst dla czytników", () => {
  const component = read("app/answer-text.tsx");
  assert.match(component, /function DecodeTail\(\{ tail \}: \{ tail: string \}\)/, "timer żyje w małym komponencie, nie w całej odpowiedzi");
  assert.match(component, /if \(window\.matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches \|\| document\.documentElement\.dataset\.motion === "off"\) return;/);
  assert.match(component, /clearInterval\(timer\)/);
  assert.match(component, /<span className="answer-decode" aria-hidden="true">\s*\{scramble\(tail\)\}\s*<\/span>\s*<span className="sr-only">\{tail\}<\/span>/);
  assert.match(component, /live && review === null \? lines\.length - 1 : -1/, "status w trakcie pisania = treść gotowa");
  assert.match(component, /\{tail && <DecodeTail tail=\{tail\} \/>\}/);
  assert.match(read("app/chat.tsx"), /live=\{status === "streaming" && message\.id === lastAssistant\?\.id && i === message\.parts\.findLastIndex/);
});
