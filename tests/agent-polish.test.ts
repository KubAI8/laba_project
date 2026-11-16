// Dopracowanie agenta: kolejność etykiet narzędzi i wykrywanie limitu kroków.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { UIMessage } from "ai";
import { toolCallSequence } from "../lib/tool-labels.ts";
import { createChatMetadata } from "../lib/step-limit.ts";
import { STUDIO_NOVA_INSTRUCTIONS } from "../lib/chat-instructions.ts";

const tool = (name: string, id: string) =>
  ({ type: `tool-${name}`, toolCallId: id, state: "output-available", input: {}, output: {} }) as UIMessage["parts"][number];
const step = { type: "step-start" } as UIMessage["parts"][number];
const source = (id: string) => ({ type: "source-url", sourceId: id, url: `https://example.com/${id}` }) as UIMessage["parts"][number];

test("etykiety: narzędzia w kolejności wywołań, powtórzenia zostają", () => {
  const parts = [step, tool("aktualnyCzas", "1"), step, tool("kursyWalut", "2"), tool("kursyWalut", "3"), step, tool("generujObraz", "4")];
  assert.deepEqual(toolCallSequence({ parts }), ["aktualnyCzas", "kursyWalut", "kursyWalut", "generujObraz"]);
});

test("etykiety: wyszukiwanie widoczne tylko po źródłach liczy się raz na krok", () => {
  const parts = [step, source("a"), source("b"), source("c"), step, tool("policzCene", "1"), step, source("d")];
  assert.deepEqual(toolCallSequence({ parts }), ["web_search", "policzCene", "web_search"]);
});

test("etykiety: wyszukiwanie z częścią narzędzia nie jest liczone drugi raz przez źródła", () => {
  const parts = [step, tool("web_search", "1"), source("a"), source("b")];
  assert.deepEqual(toolCallSequence({ parts }), ["web_search"]);
});

test("etykiety: odpowiedź bez narzędzi nie ma etykiet", () => {
  assert.deepEqual(toolCallSequence({ parts: [step, { type: "text", text: "Dzień dobry" }] }), []);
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

test("limit kroków: 5 z 5 kroków → stepLimitReached", () => {
  assert.deepEqual(runSteps(5).at(-1), { steps: 5, stepLimitReached: true, cost: { costUsd: 0, tokens: 0, usdPln: 4 } });
});

test("limit kroków: 2 kroki → zwykła odpowiedź", () => {
  assert.deepEqual(runSteps(2).at(-1), { steps: 2, stepLimitReached: false, cost: { costUsd: 0, tokens: 0, usdPln: 4 } });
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
