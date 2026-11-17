// Limity zadania agenta: wywołania narzędzi, czas, 10 s na źródło i brak ponawiania błędów.
import { test } from "node:test";
import assert from "node:assert/strict";
import { tool } from "ai";
import { z } from "zod";
import {
  MAX_TOOL_CALLS,
  REPEATED_FAILURE_MESSAGE,
  SOURCE_TIMEOUT_MESSAGE,
  TOOL_LIMIT_MESSAGE,
  createTaskBudget,
} from "../lib/agent-limits.ts";
import { createChatMetadata } from "../lib/step-limit.ts";
import { formatRunStats, stopMessage } from "../lib/run-stats.ts";

const options = { toolCallId: "1", messages: [], context: {} };
const echo = (execute: (input: { q: string }) => unknown) =>
  tool({ description: "test", inputSchema: z.object({ q: z.string() }), execute: async (input) => execute(input) });

test("narzędzie: po 10 s bez odpowiedzi zwraca „źródło nie odpowiada”", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { slow } = createTaskBudget({ maxSteps: 6 }).guard({ slow: echo(() => new Promise(() => {})) });
  const pending = slow.execute!({ q: "x" }, options);
  t.mock.timers.tick(10_000);
  assert.deepEqual(await pending, { blad: SOURCE_TIMEOUT_MESSAGE });
  assert.match(SOURCE_TIMEOUT_MESSAGE, /Źródło nie odpowiada/);
});

test("narzędzie: wyjątek staje się polem blad, a to samo wywołanie nie idzie drugi raz", async () => {
  let calls = 0;
  const { broken } = createTaskBudget({ maxSteps: 6 }).guard({
    broken: echo(() => {
      calls++;
      throw new Error("API zwróciło 500");
    }),
  });
  assert.deepEqual(await broken.execute!({ q: "a" }, options), { blad: "API zwróciło 500" });
  assert.deepEqual(await broken.execute!({ q: "a" }, options), { blad: REPEATED_FAILURE_MESSAGE });
  assert.equal(calls, 1);
  // Inne dane wejściowe to inne wywołanie — może spróbować.
  await broken.execute!({ q: "b" }, options);
  assert.equal(calls, 2);
});

test("narzędzie: wynik z polem blad też blokuje powtórkę, udany wynik nie", async () => {
  let calls = 0;
  const { flaky } = createTaskBudget({ maxSteps: 6 }).guard({
    flaky: echo(({ q }) => (calls++, q === "zle" ? { blad: "Nie znaleziono miasta." } : { ok: true })),
  });
  await flaky.execute!({ q: "zle" }, options);
  assert.deepEqual(await flaky.execute!({ q: "zle" }, options), { blad: REPEATED_FAILURE_MESSAGE });
  await flaky.execute!({ q: "ok" }, options);
  assert.deepEqual(await flaky.execute!({ q: "ok" }, options), { ok: true });
  assert.equal(calls, 3);
});

test(`limit: wywołanie nr ${MAX_TOOL_CALLS + 1} w tym samym kroku nie trafia do API`, async () => {
  let calls = 0;
  const { count } = createTaskBudget({ maxSteps: 6 }).guard({ count: echo(() => ++calls) });
  for (let i = 0; i < MAX_TOOL_CALLS; i++) await count.execute!({ q: String(i) }, options);
  assert.deepEqual(await count.execute!({ q: "extra" }, options), { blad: TOOL_LIMIT_MESSAGE });
  assert.equal(calls, MAX_TOOL_CALLS);
});

test("ostatni krok: wymuszony przez kroki, wywołania albo czas", () => {
  let now = 0;
  const budget = createTaskBudget({ maxSteps: 6, now: () => now });
  assert.equal(budget.finalStepReason(2, 5), undefined);
  assert.equal(budget.finalStepReason(5, 5), "steps");
  assert.equal(budget.finalStepReason(2, 16), "tools");
  now = 45_000;
  assert.equal(budget.finalStepReason(2, 5), "time");
  // Zapamiętany jest pierwszy powód — ten trafia do komunikatu w czacie.
  assert.equal(budget.stopReason(), "steps");
});

test("metadane: czas zadania i powód zatrzymania z budżetu", () => {
  let now = 1000;
  const metadata = createChatMetadata(6, { now: () => now, stopReason: () => "time" });
  metadata({ part: { type: "finish-step" } });
  now = 24_400;
  assert.deepEqual(metadata({ part: { type: "finish" } }), {
    steps: 1,
    durationMs: 23_400,
    stopReason: "time",
    cost: { costUsd: 0, tokens: 0, usdPln: undefined },
  });
});

test("linijka pod odpowiedzią i komunikaty po polsku", () => {
  assert.equal(formatRunStats(4, 9, 23_400), "4 kroki · 9 wywołań narzędzi · 23,4 s");
  assert.equal(formatRunStats(1, 1, 2000), "1 krok · 1 wywołanie narzędzi · 2 s");
  assert.equal(formatRunStats(6, 12, 61_000), "6 kroków · 12 wywołań narzędzi · 61 s");
  assert.equal(formatRunStats(2, 22, 500), "2 kroki · 22 wywołania narzędzi · 0,5 s");
  assert.equal(stopMessage("steps", 6), "Zatrzymałem się po 6 krokach");
  assert.equal(stopMessage("tools", 4), "Zatrzymałem się po 16 wywołaniach narzędzi");
  assert.equal(stopMessage("time", 3), "Zatrzymałem się po 60 sekundach");
});
