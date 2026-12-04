// Misje: lista w jednym miejscu, walidacja wejścia, źródła tylko z wyszukiwania — bez prawdziwego modelu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MockLanguageModelV4 } from "ai/test";
import { MISSIONS, publicMission, readMissionRequest } from "../lib/missions.ts";
import { buildSections, collectSources, runMission, stripLinks } from "../lib/run-mission.ts";
import { read } from "./helpers.ts";

const mission = MISSIONS[0];
const fact = (tekst: string, zrodlo = 1) => ({ tekst, zrodlo });
const good = { podsumowanie: "A. B. C.", fakty: [fact("a"), fact("b"), fact("c"), fact("d")], wnioski: ["x", "y"], nieustalone: ["z"] };

function model(content: object[]) {
  let calls = 0;
  const mock = new MockLanguageModelV4({
    doGenerate: async () => {
      calls++;
      return {
        content: content as never,
        finishReason: { unified: "stop", raw: "stop" },
        usage: {
          inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 1, text: 1, reasoning: 0 },
        },
        warnings: [],
      };
    },
  });
  return { mock, calls: () => calls };
}
const source = (url: string, title = "Strona") => ({ type: "source", sourceType: "url", id: url, url, title });
const run = (research: ReturnType<typeof model>, write: ReturnType<typeof model>) =>
  runMission({ mission, values: { temat: "temat" }, researchModel: research.mock, writeModel: write.mock, tools: {} });

test("wejście: nieznana misja i za długi temat to błąd; braki to prośba o uzupełnienie; dodatkowe pola są pomijane", async () => {
  const read1 = (temat: string) => readMissionRequest({ mission: "raport", values: { temat, instructions: "x" } });
  assert.equal(readMissionRequest({ mission: "inna" }).ok, false);
  assert.equal(read1("a".repeat(201)).ok, false);
  const ok = read1(" ab ");
  assert.deepEqual(ok.ok === true && ok.values, { temat: "ab" });
  const never = model([]);
  for (const [temat, expected] of [["", /Brakuje: „Temat”/], ["a", /za krótkie/]] as const) {
    const result = await runMission({ mission, values: { temat }, researchModel: never.mock, writeModel: never.mock, tools: {} });
    assert.match((result.ok === true && result.report.request) || "", expected);
  }
  assert.equal(never.calls(), 0);
});

test("sekcje: kolejność z definicji, liczba punktów pilnowana, adresy modelu znikają z treści", () => {
  const build = (change: object) => buildSections(mission, { ...good, ...change }, 2);
  assert.deepEqual(build({})?.map((s) => s.title), ["Podsumowanie", "Fakty", "Wnioski", "Czego nie udało się ustalić"]);
  assert.equal(build({ fakty: good.fakty.slice(0, 3) }), null);
  assert.equal(build({ wnioski: ["1", "2", "3", "4"] }), null);
  assert.equal(build({ zrodla: [] }), null);
  assert.equal(stripLinks("Fakt ([x.pl](https://x.pl/a)). Zob. [tu](https://y.pl) https://z.pl"), "Fakt. Zob. tu");
});

test("fakty kończą się numerem istniejącego źródła, wnioski nie mają numerów, brak braków ma własny napis", () => {
  const sections = buildSections(
    mission,
    { ...good, fakty: [fact("Pierwszy [9].", 2), fact("zmyślone", 3), fact("zero", 0), fact("drugi")], wnioski: ["wniosek [1]", "inny"], nieustalone: [] },
    2,
  )!;
  assert.deepEqual(sections[1].items, ["Pierwszy [2]", "drugi [1]"]);
  assert.deepEqual(sections[2].items, ["wniosek", "inny"]);
  assert.equal(sections[3].text, "Agent nie wskazał żadnych braków.");
  assert.equal(buildSections(mission, { ...good, fakty: [1, 2, 3, 4].map(() => fact("x", 7)) }, 2), null);
});

test("źródła: dokładnie te z wyszukiwania, tylko http(s), bez powtórek", async () => {
  assert.equal(collectSources([source("javascript:alert(1)"), source("zle")]).length, 0);
  const research = model([source("https://a.pl/x", "A"), source("https://a.pl/x"), source("javascript:alert(1)"), { type: "text", text: "notatki" }]);
  const write = model([{ type: "text", text: JSON.stringify({ ...good, podsumowanie: "Zob. https://wymyslone.pl" }) }]);
  const result = await run(research, write);
  assert.equal(result.ok, true);
  if (result.ok !== true) return;
  assert.deepEqual(result.report.sources, [{ url: "https://a.pl/x", title: "A" }]);
  assert.ok(!JSON.stringify(result.report).includes("wymyslone"));
});

test("brak wyników wyszukiwania: pusty raport z informacją, bez pisania z pamięci", async () => {
  const write = model([]);
  const result = await run(model([{ type: "text", text: "nic" }]), write);
  assert.deepEqual(result, { ok: true, report: { sections: [], sources: [] } });
  assert.equal(write.calls(), 0);
});

test("zabezpieczenia: sesja przed modelem, brak bazy, instrukcje nie trafiają do przeglądarki", () => {
  const route = read("app/api/misje/route.ts");
  const body = route.slice(route.indexOf("export async function POST"));
  assert.ok(body.indexOf("await requireSession()") < body.indexOf("req.json()"));
  assert.doesNotMatch(read("lib/run-mission.ts"), /getSupabase|getUserDb|saveExchange/);
  // Zapis tylko dla misji z saveRuns i tylko klientem zalogowanej osoby; raport niczego nie zapisuje.
  assert.doesNotMatch(route, /getSupabase|saveExchange/);
  assert.match(route, /request\.mission\.saveRuns && !result\.report\.request/);
  assert.equal(mission.saveRuns, undefined);
  const client = read("app/misje/mission-runner.tsx");
  assert.doesNotMatch(client, /^import \{[^}]*\} from "\.\.\/\.\.\/lib\/(missions|run-mission)"/m);
  assert.deepEqual(Object.keys(publicMission(mission)), ["id", "name", "description", "fields", "details"]);
  assert.match(client, /Agent pracuje…/);
  assert.match(read("app/api/agent/route.ts"), /web_search: webSearchTool\(openrouter\)/);
});
