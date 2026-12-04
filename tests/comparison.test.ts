// Misja „Porównanie trzech firm”: wejście, tabela z pól sprawdzanych na serwerze, źródła — bez prawdziwego modelu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MockLanguageModelV4 } from "ai/test";
import { findMission, missingData, readMissionRequest } from "../lib/missions.ts";
import { reportToText, splitCriteria } from "../lib/mission-texts.ts";
import { buildTable } from "../lib/comparison.ts";
import { runMission } from "../lib/run-mission.ts";

const values = { firma1: "Alfa", firma2: "Beta", firma3: "Gamma", kryteria: "cena, wsparcie", dlaKogo: "dla małego biura" };
const mission = findMission("porownanie")!;

function reply(content: object[]) {
  return {
    content: content as never,
    finishReason: { unified: "stop" as const, raw: "stop" },
    usage: { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } },
    warnings: [],
  };
}
// Wyszukiwanie: Alfa i Beta mają po jednym źródle, Gamma żadnego (chyba że `none` — wtedy nikt).
const searcher = (none = false) =>
  new MockLanguageModelV4({
    doGenerate: async ({ prompt }) => {
      const company = /Firma lub produkt: (\w+)/.exec(JSON.stringify(prompt))![1];
      const url = `https://${company.toLowerCase()}.pl/`;
      return reply(
        none || company === "Gamma"
          ? [{ type: "text", text: "nic" }]
          : [{ type: "source", sourceType: "url", id: url, url, title: company }, { type: "text", text: "notatki" }],
      );
    },
  });
const cell = (wartosc: string, zrodlo: number | null) => ({ wartosc, zrodlo });
const answer = (rekomendacja: string, change: object = {}) => ({
  k1: { A: cell("0 zł", 1), B: cell("100 zł", null), C: cell("5 zł", 1) },
  k2: { A: cell("czat https://x.pl", 1), B: cell("telefon", 7), C: cell("brak danych", null) },
  rekomendacja,
  podstawy: ["k1"],
  warunek: "na niskiej cenie.",
  uzasadnienie: "Ma darmowy plan.",
  ...change,
});
function writer(output: object) {
  let calls = 0;
  const model = new MockLanguageModelV4({ doGenerate: async () => (calls++, reply([{ type: "text", text: JSON.stringify(output) }])) });
  return { model, calls: () => calls };
}
const run = (research: MockLanguageModelV4, write: ReturnType<typeof writer>) =>
  runMission({ mission, values, researchModel: research, writeModel: write.model, tools: {} });

test("wejście: trzy różne firmy i od 2 do 5 różnych kryteriów", () => {
  const ok = (change: object) => {
    const request = readMissionRequest({ mission: "porownanie", values: { ...values, ...change } });
    return request.ok === true && missingData(request.mission, request.values) === null;
  };
  assert.equal(ok({}), true);
  assert.equal(ok({ firma2: "alfa" }), false);
  assert.equal(ok({ firma3: " ", dlaKogo: "" }), true, "dwie firmy wystarczą");
  assert.equal(ok({ firma2: " " }), false);
  assert.equal(ok({ firma4: "alfa" }), false);
  assert.equal(ok({ kryteria: "cena" }), false);
  assert.equal(ok({ kryteria: "cena, Cena, , " }), false);
  assert.equal(ok({ kryteria: "a,b,c,d,e,f" }), false);
  assert.equal(ok({ kryteria: "a".repeat(61) + ",b" }), false);
  assert.deepEqual(splitCriteria(" a, b ,A,, c"), ["a", "b", "c"]);
});

test("tabela: nazwy z formularza, komórka bez źródła tej firmy to brak danych, źródłowe „0 zł” zostaje", async () => {
  const result = await run(searcher(), writer(answer("A")));
  assert.equal(result.ok, true);
  if (result.ok !== true) return;
  const table = result.report.table!;
  assert.deepEqual(table.companies, ["Alfa", "Beta", "Gamma"]);
  assert.deepEqual(table.rows, [
    { criterion: "cena", cells: ["0 zł", null, null] },
    { criterion: "wsparcie", cells: ["czat", null, null] },
  ]);
  assert.equal(table.recommendation, null);
  assert.match(table.notes.join(" "), /brakuje 4 z 6/);
  assert.deepEqual(result.report.sources.map((s) => s.url), ["https://alfa.pl/", "https://beta.pl/"]);
});

test("rekomendacja: wynika z tabeli i ma warunek; za dużo braków, pusta podstawa albo zła litera — bez rekomendacji", () => {
  const sources = [1, 2, 3].map((i) => [{ url: `https://${i}.pl/`, title: "s" }]);
  const full = (change: object = {}) => ({
    k1: { A: cell("1", 1), B: cell("2", 1), C: cell("3", 1) },
    k2: { A: cell("4", 1), B: cell("5", 1), C: cell("brak danych", null) },
    rekomendacja: "A",
    podstawy: ["k1"],
    warunek: "na niskiej cenie.",
    uzasadnienie: "Najtaniej.",
    ...change,
  });
  const build = (change: object = {}) => buildTable(["Alfa", "Beta", "Gamma"], ["cena", "wsparcie"], sources, full(change));
  assert.deepEqual(build()!.recommendation, { company: "Alfa", condition: "niskiej cenie", reason: "Najtaniej." });
  assert.equal(build({ rekomendacja: "C", podstawy: ["k2"] })!.recommendation, null);
  assert.equal(build({ podstawy: ["k9"] }), null);
  assert.equal(build({ rekomendacja: "D" }), null);
});

test("zero źródeł dla wszystkich: tabela z samym brakiem danych i bez drugiego wywołania modelu", async () => {
  const write = writer({});
  const result = await run(searcher(true), write);
  assert.equal(write.calls(), 0);
  assert.equal(result.ok === true && result.report.table!.rows.every((row) => row.cells.every((c) => c === null)), true);
});

test("„Dla kogo wybieramy”: opcjonalne, a podane trafia do obu kroków i do skopiowanego tekstu", async () => {
  assert.match(missingData(mission, { ...values, dlaKogo: "", firma2: "" })!, /^Brakuje: „Druga firma lub produkt”\. /);
  const prompts: string[] = [];
  const spy = (model: MockLanguageModelV4) =>
    new MockLanguageModelV4({ doGenerate: async (options) => (prompts.push(JSON.stringify(options.prompt)), model.doGenerate(options)) });
  const write = writer(answer("A"));
  const result = await runMission({ mission, values, researchModel: spy(searcher()), writeModel: spy(write.model), tools: {} });
  assert.equal(prompts.length, 4);
  assert.ok(prompts.every((prompt) => prompt.includes("Dla kogo wybieramy: dla małego biura")));
  assert.equal(result.ok, true);
  if (result.ok !== true) return;
  const text = reportToText("Porównanie", result.report, "2026-12-04T10:00:00Z");
  for (const part of ["Dla kogo wybieramy: dla małego biura", "- Gamma: brak danych", "[1] Alfa — https://alfa.pl/", "Misja wykonana: 4 grudnia 2026"]) {
    assert.ok(text.includes(part), part);
  }
});

test("dwie albo pięć firm: tyle kolumn, ile podano; bez „Dla kogo” nie ma o nim mowy", async () => {
  const two = { firma1: "Alfa", firma2: "Beta", firma3: "", kryteria: "cena, wsparcie", dlaKogo: "" };
  const row = { A: cell("1", 1), B: cell("2", 1) };
  const write = writer({ k1: row, k2: row, rekomendacja: "B", podstawy: ["k1"], warunek: "cenie", uzasadnienie: "Tak." });
  const result = await runMission({ mission, values: two, researchModel: searcher(), writeModel: write.model, tools: {} });
  assert.equal(result.ok, true);
  if (result.ok !== true) return;
  assert.deepEqual(result.report.table!.companies, ["Alfa", "Beta"]);
  assert.equal(result.report.table!.recommendation?.company, "Beta");
  assert.ok(!reportToText("x", result.report, "2026-12-04T10:00:00Z").includes("Dla kogo"));
  const five = ["A1", "B1", "C1", "D1", "E1"];
  const full = Object.fromEntries(["A", "B", "C", "D", "E"].map((l) => [l, cell("x", 1)]));
  const table = buildTable(five, ["cena"], five.map(() => [{ url: "https://a.pl/", title: "a" }]), {
    k1: full, rekomendacja: "E", podstawy: ["k1"], warunek: "cenie", uzasadnienie: "Tak.",
  });
  assert.equal(table!.recommendation?.company, "E1");
});
