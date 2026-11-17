// Dopracowanie agenta: kolejność etykiet narzędzi i wykrywanie limitu kroków.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { UIMessage } from "ai";
import { toolSteps } from "../lib/tool-labels.ts";
import { createChatMetadata } from "../lib/step-limit.ts";
import { STUDIO_NOVA_INSTRUCTIONS } from "../lib/chat-instructions.ts";

const tool = (name: string, id: string) =>
  ({ type: `tool-${name}`, toolCallId: id, state: "output-available", input: {}, output: {} }) as UIMessage["parts"][number];
const step = { type: "step-start" } as UIMessage["parts"][number];
const source = (id: string) => ({ type: "source-url", sourceId: id, url: `https://example.com/${id}` }) as UIMessage["parts"][number];

test("etykiety: narzędzia w kolejności kroków, powtórzenia w kroku liczone", () => {
  const parts = [step, tool("czas", "1"), step, tool("waluty", "2"), tool("waluty", "3"), step, tool("generujObraz", "4")];
  assert.deepEqual(toolSteps({ parts }), [[{ name: "czas", count: 1 }], [{ name: "waluty", count: 2 }], [{ name: "generujObraz", count: 1 }]]);
});

test("etykiety: wyszukiwanie widoczne tylko po źródłach liczy się raz na krok", () => {
  const parts = [step, source("a"), source("b"), source("c"), step, tool("policzCene", "1"), step, source("d")];
  assert.deepEqual(toolSteps({ parts }), [[{ name: "web_search", count: 1 }], [{ name: "policzCene", count: 1 }], [{ name: "web_search", count: 1 }]]);
});

test("etykiety: wyszukiwanie z częścią narzędzia nie jest liczone drugi raz przez źródła", () => {
  const parts = [step, tool("web_search", "1"), source("a"), source("b")];
  assert.deepEqual(toolSteps({ parts }), [[{ name: "web_search", count: 1 }]]);
});

test("etykiety: odpowiedź bez narzędzi nie ma etykiet", () => {
  assert.deepEqual(toolSteps({ parts: [step, { type: "text", text: "Dzień dobry" }] }), []);
});

function runSteps(stepCount: number, maxSteps = 5) {
  const metadata = createChatMetadata(maxSteps, { now: () => 123, usdPln: 4 });
  const results = [metadata({ part: { type: "start" } })];
  for (let i = 0; i < stepCount; i++) {
    results.push(metadata({ part: { type: "finish-step", response: { modelId: "google/gemini-x" } } }));
  }
  results.push(metadata({ part: { type: "finish" } }));
  return results;
}

test("limit kroków: 5 z 5 kroków → stopReason steps", () => {
  assert.deepEqual(runSteps(5).at(-1), { steps: 5, durationMs: 0, stopReason: "steps", cost: { costUsd: 0, tokens: 0, usdPln: 4 } });
});

test("limit kroków: 2 kroki → zwykła odpowiedź", () => {
  assert.deepEqual(runSteps(2).at(-1), { steps: 2, durationMs: 0, stopReason: undefined, cost: { costUsd: 0, tokens: 0, usdPln: 4 } });
});

test("metadane: czas pobrania na starcie, ID modelu z każdego kroku", () => {
  const [start, firstStep] = runSteps(1);
  assert.deepEqual(start, { fetchedAt: 123 });
  assert.deepEqual(firstStep, { modelId: "google/gemini-x" });
});

test("instrukcja: przy zadaniu złożonym najpierw zbieraj, potem twórz", () => {
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /najpierw zbierz informacje/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /dopiero potem twórz/);
});

test("ostatni krok: model mówi, czego brakuje, bez wymyślonych błędów i bez technicznych powodów", async () => {
  const { LAST_STEP_INSTRUCTIONS } = await import("../lib/chat-instructions.ts");
  assert.match(LAST_STEP_INSTRUCTIONS, /zapytaj o nie w kolejnej wiadomości/);
  assert.match(LAST_STEP_INSTRUCTIONS, /nie pisz o błędach ani awariach/);
  // Ostatni krok zachowuje zasady Studio Nova — nie zastępuje ich.
  assert.ok(LAST_STEP_INSTRUCTIONS.startsWith(STUDIO_NOVA_INSTRUCTIONS));
});

test("pętla ReAct: limit 6 kroków i praca krok po kroku w instrukcji", async () => {
  const { MAX_STEPS, STUDIO_NOVA_INSTRUCTIONS, LAST_STEP_INSTRUCTIONS } = await import("../lib/chat-instructions.ts");
  assert.equal(MAX_STEPS, 6);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /użyj narzędzia, przeczytaj wynik i dopiero wtedy zdecyduj o następnym kroku/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /Nie zgaduj danych, które możesz sprawdzić/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /najwyżej 6 kroków/);
  assert.match(LAST_STEP_INSTRUCTIONS, /Zacznij od tego, co udało się ustalić/);
});

test("kroki: kilka narzędzi w jednym kroku to jeden krok z licznikiem", async () => {
  const { toolSteps } = await import("../lib/tool-labels.ts");
  const parts = [
    step, tool("dataZaDni", "1"),
    step, ...["a", "b", "c"].map((id) => tool("pogoda", id)),
    step, tool("waluty", "d"), tool("kalkulator", "e"),
    step, source("x"), source("y"),
    step, { type: "text", text: "Gotowe" } as UIMessage["parts"][number],
  ];
  assert.deepEqual(toolSteps({ parts }), [
    [{ name: "dataZaDni", count: 1 }],
    [{ name: "pogoda", count: 3 }],
    [{ name: "waluty", count: 1 }, { name: "kalkulator", count: 1 }],
    [{ name: "web_search", count: 1 }],
  ]);
});
