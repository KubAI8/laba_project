// Tryb „Porównaj”: kształt danych, rekomendacja tylko z dwóch podanych miast, notatki o braku danych.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MockLanguageModelV4 } from "ai/test";
import { COMPARE_INSTRUCTIONS, compareRequestSchema, comparePrompt, compareTrips } from "../lib/travel-compare.ts";

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};
const answer = (json: object | string) =>
  new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text: typeof json === "string" ? json : JSON.stringify(json) }],
      finishReason: { unified: "stop", raw: "stop" },
      usage,
      warnings: [],
    }),
  });

const ok = (tytul: string, wartosc: string) => ({ tytul, zrodlo: "źródło", wartosc, szczegoly: [] });
const missing = (tytul: string, zrodlo: string) => ({ tytul, zrodlo, blad: "x" });
const lisbon = { miasto: "Lizbona", kraj: "Portugalia", karty: [ok("Pogoda", "11…18 °C"), ok("Waluta", "1 EUR = 4,4 PLN")] };
const rome = { miasto: "Rzym", kraj: "Włochy", karty: [ok("Pogoda", "5…9 °C"), missing("Waluta", "NBP, tabela A")] };
const request = (a = lisbon, b = rome) => ({ data: "2026-11-20", miasta: [a, b] });

test("porównanie: dokładnie dwa różne miasta i poprawna data", () => {
  assert.equal(compareRequestSchema.safeParse(request()).success, true);
  assert.equal(compareRequestSchema.safeParse({ data: "2026-11-20", miasta: [lisbon] }).success, false);
  assert.equal(compareRequestSchema.safeParse({ data: "2026-11-20", miasta: [lisbon, rome, rome] }).success, false);
  assert.equal(compareRequestSchema.safeParse({ ...request(), data: "jutro" }).success, false);
  // To samo miasto, także z innym zapisem wielkości liter i spacjami.
  const same = compareRequestSchema.safeParse(request(lisbon, { ...lisbon, miasto: " lizbona " }));
  assert.equal(same.success, false);
  assert.match(String(!same.success && same.error.issues[0].message), /dwa różne miasta/);
});

test("porównanie: prompt ma oba miasta z etykietami A i B i dane kart", () => {
  const prompt = comparePrompt(request());
  assert.match(prompt, /Miasto A:\nPodróż: Lizbona \(Portugalia\), dzień 2026-11-20/);
  assert.match(prompt, /Miasto B:\nPodróż: Rzym \(Włochy\), dzień 2026-11-20/);
  assert.match(prompt, /- Pogoda: 11…18 °C/);
  assert.match(prompt, /- Waluta: brak danych/);
  assert.match(COMPARE_INSTRUCTIONS, /opierać się na konkretnych danych z kart/);
  assert.match(COMPARE_INSTRUCTIONS, /Nie wymyślaj liczb/);
  // Uzasadnienie spójne: wady wybranego miasta jako zastrzeżenie, a odległość do święta nie jest argumentem.
  assert.match(COMPARE_INSTRUCTIONS, /najpierw pogoda/);
  assert.match(COMPARE_INSTRUCTIONS, /nie jest zaletą ani wadą/);
  assert.match(COMPARE_INSTRUCTIONS, /Zastrzeżenie/);
});

test("porównanie: wybór „B” daje drugie miasto, uzasadnienie i notatkę o braku waluty", async () => {
  const result = await compareTrips(answer({ wybor: "B", uzasadnienie: "W Rzymie jest chłodniej." }), request());
  assert.deepEqual(result.rekomendacja, { indeks: 1, miasto: "Rzym", uzasadnienie: "W Rzymie jest chłodniej." });
  assert.deepEqual(result.uwagi, [
    "Rzym: Zabrakło danych z: Waluta (NBP, tabela A) — tej części nie uwzględniam, spróbuj odświeżyć.",
  ]);
});

test("porównanie: wybór spoza A/B jest odrzucony, nie zamieniany na miasto", async () => {
  await assert.rejects(compareTrips(answer({ wybor: "Paryż", uzasadnienie: "Bo tak." }), request()));
  await assert.rejects(compareTrips(answer("to nie jest JSON"), request()));
});

test("porównanie: gdy jedno miasto nie ma żadnych danych, model nie jest wołany i nie ma rekomendacji", async () => {
  const model = answer({ wybor: "A", uzasadnienie: "x" });
  const empty = { miasto: "Rzym", kraj: "Włochy", karty: [missing("Pogoda", "Open-Meteo"), missing("Waluta", "NBP, tabela A")] };
  const result = await compareTrips(model, request(lisbon, empty));
  assert.equal(result.rekomendacja, null);
  assert.equal(model.doGenerateCalls.length, 0);
  assert.match(result.uwagi.join(" "), /Nie wybieram miasta: brak jakichkolwiek danych dla: Rzym/);
});
