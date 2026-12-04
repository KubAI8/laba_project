// Misja „Notatki ze spotkania”: bez narzędzi, każde zadanie z osobą i terminem albo z dopiskiem — bez prawdziwego modelu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MockLanguageModelV4 } from "ai/test";
import { buildMeeting, type Meeting } from "../lib/meeting.ts";
import { MISSIONS, findMission, publicMission, readMissionRequest } from "../lib/missions.ts";
import { reportToText } from "../lib/mission-texts.ts";
import { runMission } from "../lib/run-mission.ts";

const notes = "Spotkanie\nOla przygotuje ofertę do piątku.\nMarek ma zadzwonić do klienta.\nTrzeba zamówić salę.";
const answer = {
  sa_notatki: true,
  czego_brakuje: null,
  ustalenia: ["Przygotowujemy ofertę", " "],
  zadania: [
    { co: "Przygotować ofertę", kto: "Ola", termin: "do piątku" },
    { co: "Zadzwonić do klienta", kto: "Marek", termin: "do 12 grudnia" },
    { co: "Zamówić salę", kto: "Zenon", termin: null },
  ],
  pytania: [],
};

test("zadania: wymyślona osoba lub termin zamieniają się w dopisek", () => {
  const meeting = (buildMeeting(notes, answer) as { meeting: Meeting }).meeting;
  assert.deepEqual(meeting.tasks.map((t) => [t.who, t.due]), [
    ["Ola", "do piątku"],
    ["Marek", "brak terminu (brak danych)"],
    ["brak danych", "brak terminu (brak danych)"],
  ]);
  assert.deepEqual(meeting.decisions, ["Przygotowujemy ofertę"]);
  assert.equal(buildMeeting(notes, { ...answer, extra: 1 }), null);
});

test("misja: jedno wywołanie bez narzędzi i bez wyszukiwania; tekst do kopiowania ma trzy sekcje", async () => {
  const mission = findMission("notatki")!;
  assert.equal(readMissionRequest({ mission: "notatki", values: { notatki: " " } }).ok, true, "pustym polem zajmuje się misja");
  assert.equal(readMissionRequest({ mission: "notatki", values: { notatki: notes } }).ok, true);
  let tools: unknown;
  const model = new MockLanguageModelV4({
    doGenerate: async (options) => {
      tools = options.tools;
      return {
        content: [{ type: "text", text: JSON.stringify(answer) }],
        finishReason: { unified: "stop", raw: "stop" },
        usage: { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } },
        warnings: [],
      };
    },
  });
  const never = new MockLanguageModelV4({ doGenerate: async () => assert.fail("bez wyszukiwania") });
  const result = await runMission({ mission, values: { notatki: notes }, researchModel: never, writeModel: model, tools: {} });
  assert.ok(!tools || (tools as unknown[]).length === 0);
  assert.equal(result.ok, true);
  if (result.ok !== true) return;
  const text = reportToText(mission.name, result.report, "2026-12-04T10:00:00Z");
  for (const part of ["Ustalenia", "Zadania", "- Marek: Zadzwonić do klienta (brak terminu (brak danych))", "Pytania otwarte\nbrak danych"]) assert.ok(text.includes(part), part);
  assert.ok(!text.includes("Źródła"));
});

test("puste i za krótkie notatki: prośba o uzupełnienie bez wywołania modelu; tekst nie na temat też bez zgadywania", async () => {
  const mission = findMission("notatki")!;
  const never = new MockLanguageModelV4({ doGenerate: async () => assert.fail("model nie powinien być wołany") });
  for (const [input, expected] of [["", /pole jest puste/], ["spotkanie ok", /za krótkie/]] as const) {
    const result = await runMission({ mission, values: { notatki: input }, researchModel: never, writeModel: never, tools: {} });
    assert.match((result.ok === true && result.report.request) || "", expected);
  }
  const off = buildMeeting(notes, { ...answer, sa_notatki: false, czego_brakuje: "To przepis na zupę, brakuje notatek." });
  assert.deepEqual(off, { request: "To przepis na zupę, brakuje notatek. Uzupełnij notatki i uruchom misję ponownie." });
  assert.ok("request" in buildMeeting(notes, { ...answer, ustalenia: [], zadania: [], pytania: [] })!);
  for (const entry of MISSIONS) assert.ok(Object.values(entry.details).every((text) => text.length > 20), `${entry.id}: pełny opis`);
  assert.deepEqual(Object.keys(publicMission(mission)), ["id", "name", "description", "fields", "details", "saveRuns"]);
});

test("„kiedyś” czy „wkrótce” to nie termin, nawet gdy stoi w notatkach", () => {
  for (const vague of ["kiedyś", "wkrótce"]) {
    const result = buildMeeting(`Trzeba ${vague} podmienić dokumenty w bazie wiedzy.`, { ...answer, zadania: [{ co: "Podmienić", kto: null, termin: vague }] });
    assert.equal((result as { meeting: Meeting }).meeting.tasks[0].due, "brak terminu (brak danych)");
  }
});
