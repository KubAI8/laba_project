// Odpowiedź jako raport systemu: rozkład formatu „Kategoria / Szkic / Do sprawdzenia” na części do wyświetlenia.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseAnswer, parseReview, splitInline } from "../lib/answer-format.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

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
  assert.match(chat, /message\.role === "assistant" \? \(\s*<AnswerText key=\{i\} text=\{part\.text\} \/>/);
  const component = read("app/answer-text.tsx");
  assert.match(component, /review\.needsReview \? "Do weryfikacji" : "Bez weryfikacji"/);
  assert.match(component, /className="answer-aside"/);
  const css = read("app/nexus.css");
  assert.match(css, /\.answer-flag \{[^}]*color: var\(--text\);/, "tekst sygnału w kolorze tekstu (kontrast), kolor tylko na obrysie");
});
