// Własny scenariusz wielokrokowy: roast → wycena → karta → rada dobrana do karty.
// Prawdziwe narzędzia i prawdziwa pętla AI SDK z limitami z route; atrapy tylko dla modelu i sieci.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateText, isStepCount, type ToolSet } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { MAX_STEPS, STUDIO_NOVA_INSTRUCTIONS } from "../lib/chat-instructions.ts";
import { MAX_TOOL_CALLS, REPEATED_FAILURE_MESSAGE, createTaskBudget } from "../lib/agent-limits.ts";
import { roastMe } from "../lib/roast.ts";
import { policzCene } from "../lib/price.ts";
import { kartaDnia } from "../lib/tarot.ts";
import { radaNaDzis } from "../lib/advice.ts";
import { pogoda } from "../lib/weather.ts";

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};
type Decision = { tool: string; input: object } | { text: string };

// Atrapa modelu: o następnym kroku decyduje funkcja, która widzi całą dotychczasową rozmowę
// (w tym wyniki narzędzi) — dokładnie to, co widziałby prawdziwy model.
function agent(decide: (seen: string, step: number, toolChoice: string | undefined) => Decision) {
  let step = 0;
  return new MockLanguageModelV4({
    doGenerate: async (options) => {
      const d = decide(JSON.stringify(options.prompt), step, options.toolChoice?.type);
      const id = String(++step);
      return "text" in d
        ? { content: [{ type: "text" as const, text: d.text }], finishReason: { unified: "stop" as const, raw: "stop" }, usage, warnings: [] }
        : {
            content: [{ type: "tool-call" as const, toolCallId: id, toolName: d.tool, input: JSON.stringify(d.input) }],
            finishReason: { unified: "tool-calls" as const, raw: "tool_calls" },
            usage,
            warnings: [],
          };
    },
  });
}

const tarot = (name: string) => ({ cards: [{ name, type: "major", meaning_up: `${name} up`, meaning_rev: `${name} rev` }] });
// Atrapa sieci wybierana po adresie; zlicza zapytania do każdego źródła.
function fakeNetwork(t: { mock: { method: typeof import("node:test").mock.method } }, table: [string, number, unknown][]) {
  const hits: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string | URL) => {
    hits.push(String(url));
    const hit = table.find(([part]) => String(url).includes(part));
    return hit ? new Response(JSON.stringify(hit[2]), { status: hit[1] }) : new Response("{}", { status: 404 });
  });
  return hits;
}

// Ta sama pętla co w app/api/agent/route.ts: nakładka na narzędzia, ostatni krok bez narzędzi.
function runLikeRoute(model: MockLanguageModelV4, tools: ToolSet, prompt: string) {
  const budget = createTaskBudget({ maxSteps: MAX_STEPS });
  const guarded = budget.guard(tools);
  const result = generateText({
    model,
    instructions: STUDIO_NOVA_INSTRUCTIONS,
    prompt,
    tools: guarded,
    stopWhen: isStepCount(MAX_STEPS),
    prepareStep: ({ stepNumber, steps }) =>
      budget.finalStepReason(stepNumber, steps.reduce((sum, s) => sum + s.toolCalls.length, 0)) ? { toolChoice: "none" } : undefined,
  });
  return { result, budget };
}

const COMMAND =
  "Roastuj mnie za to, że odkładam wycenę. Potem policz cenę 6 konsultacji i wylosuj kartę na pocieszenie, a do karty dobierz radę na dziś.";
const topicFor = (seen: string) => (seen.includes("The Tower") ? "change" : "luck");

test("scenariusz: roast → cena → karta → rada; każdy krok korzysta z wyniku poprzedniego", async (t) => {
  fakeNetwork(t, [
    ["tarotapi.dev", 200, tarot("The Tower")],
    ["adviceslip.com/advice/search/change", 200, { total_results: "1", slips: [{ id: 7, advice: "Change is the only constant." }] }],
  ]);
  const model = agent((seen, step) => {
    if (step === 0) return { tool: "roastMe", input: { poziom: 2, powod: "sam poprosił o roast za odkładanie wyceny" } };
    if (step === 1) return { tool: "policzCene", input: { ilosc: 6, cenaJednostkowaPLN: 150, rodzajCeny: "brutto", stawkaVatProc: 23 } };
    if (step === 2) return { tool: "kartaDnia", input: { liczbaKart: 1 } };
    // Temat rady wynika z karty z poprzedniego kroku — tego nie da się zrobić równolegle.
    if (step === 3) return { tool: "radaNaDzis", input: { temat: topicFor(seen) } };
    return { text: "Szkic: roast, 900 zł brutto, karta The Tower (to zabawa), rada: Change is the only constant." };
  });
  const { result } = runLikeRoute(model, { roastMe, policzCene, kartaDnia, radaNaDzis }, COMMAND);
  const done = await result;

  assert.deepEqual(done.steps.flatMap((s) => s.toolCalls.map((c) => c.toolName)), ["roastMe", "policzCene", "kartaDnia", "radaNaDzis"]);
  assert.ok(done.steps.length >= 3);
  // Temat rady = wynik karty; rada naprawdę pasuje do tematu.
  const advice = done.steps[3].toolResults[0].output as { temat: string; pasujeDoTematu: boolean };
  assert.equal(advice.temat, "change");
  assert.equal(advice.pasujeDoTematu, true);
  // Każde kolejne wywołanie modelu widzi wynik poprzedniego narzędzia.
  const seenBy = model.doGenerateCalls.map((c) => JSON.stringify(c.prompt));
  assert.ok(seenBy[1].includes("roastMe") && seenBy[1].includes("zasady"));
  assert.ok(seenBy[2].includes("sumaBruttoPLN"));
  assert.ok(seenBy[3].includes("The Tower"));
  assert.ok(seenBy[4].includes("Change is the only constant."));
  const price = done.steps[1].toolResults[0].output as { sumaBruttoPLN: number };
  assert.equal(price.sumaBruttoPLN, 900);
});

test("scenariusz: instrukcja każe wybrać temat rady z karty i trzymać format roastu", () => {
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /temat rady wybierz z karty/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /Tryb roast/);
});

test("błąd narzędzia: nieznane miasto → agent nie ponawia, idzie dalej i oddaje wynik częściowy", async (t) => {
  const hits = fakeNetwork(t, [
    ["geocoding-api", 200, {}], // brak pola results = nie ma takiego miasta
    ["tarotapi.dev", 200, tarot("The Sun")],
  ]);
  const model = agent((seen, step) => {
    if (step === 0) return { tool: "pogoda", input: { miasto: "Xyzqwerty" } };
    // Model „upiera się” i próbuje dokładnie tego samego wywołania jeszcze raz.
    if (step === 1) return { tool: "pogoda", input: { miasto: "Xyzqwerty" } };
    if (step === 2) return { tool: "kartaDnia", input: { liczbaKart: 1 } };
    return { text: "Pogody dla Xyzqwerty nie udało się sprawdzić (nie znalazłem miasta). Karta dnia: The Sun (to zabawa)." };
  });
  const { result } = runLikeRoute(model, { pogoda, kartaDnia }, "Sprawdź pogodę w Xyzqwerty i wylosuj kartę.");
  const done = await result;

  const outputs = done.steps.flatMap((s) => s.toolResults.map((r) => r.output as Record<string, unknown>));
  assert.match(String(outputs[0].blad), /Nie znalazłem miasta „Xyzqwerty”/);
  // Drugie takie samo wywołanie zablokował kod, bez zapytania do API.
  assert.equal(outputs[1].blad, REPEATED_FAILURE_MESSAGE);
  assert.equal(hits.filter((url) => url.includes("geocoding-api")).length, 1);
  // Pozostałe narzędzie działa, a odpowiedź mówi wprost, czego nie sprawdzono.
  assert.ok("karty" in outputs[2]);
  assert.match(done.text, /nie udało się sprawdzić/);
});

test("limit: agent, który nie przestaje losować kart, zatrzymuje się po MAX_STEPS i odpowiada tekstem", async (t) => {
  fakeNetwork(t, [["tarotapi.dev", 200, tarot("The Star")]]);
  let lastToolChoice: string | undefined;
  const model = agent((_seen, step, toolChoice) => {
    lastToolChoice = toolChoice;
    // Model chciałby losować w nieskończoność; tylko brak narzędzi w ostatnim kroku zmusza go do tekstu.
    return toolChoice === "none"
      ? { text: "Zatrzymałem się po limicie kroków. Udało się wylosować kilka kart (to zabawa), reszty nie zdążyłem." }
      : { tool: "kartaDnia", input: { liczbaKart: step % 2 === 0 ? 1 : 3 } };
  });
  const { result, budget } = runLikeRoute(model, { kartaDnia }, "Wylosuj mi karty dla całego zespołu, po jednej, aż do skutku.");
  const done = await result;

  assert.equal(done.steps.length, MAX_STEPS);
  assert.equal(lastToolChoice, "none");
  assert.equal(budget.stopReason(), "steps");
  assert.ok(done.text.length > 0, "zamiast pustej odpowiedzi jest tekst z tym, co się udało");
  // Ostatni krok bez narzędzi: wywołań narzędzi jest o jedno mniej niż kroków.
  assert.equal(done.steps.flatMap((s) => s.toolCalls).length, MAX_STEPS - 1);
});

test(`limit: ponad ${MAX_TOOL_CALLS} wywołań w jednym kroku — nadmiarowe nie trafiają do API`, async (t) => {
  const hits = fakeNetwork(t, [["tarotapi.dev", 200, tarot("The Moon")]]);
  const budget = createTaskBudget({ maxSteps: MAX_STEPS });
  const { kartaDnia: guarded } = budget.guard({ kartaDnia });
  const options = { toolCallId: "x", messages: [], context: {} };
  const outputs = [];
  for (let i = 0; i < MAX_TOOL_CALLS + 4; i++) outputs.push(await guarded.execute!({ liczbaKart: i % 2 === 0 ? 1 : 3 }, options));
  const blocked = outputs.filter((o) => typeof o === "object" && o !== null && "blad" in o);
  assert.ok(blocked.length >= 4, "wywołania ponad limit lub powtórki zwracają blad");
  assert.ok(hits.length <= MAX_TOOL_CALLS);
});
