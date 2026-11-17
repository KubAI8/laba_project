// Historia po „Stop”: przerwane wywołania narzędzi nie wracają do modelu.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { UIMessage } from "ai";
import { STOPPED_BY_USER_NOTE, prepareHistory } from "../lib/chat-history.ts";
import { STUDIO_NOVA_INSTRUCTIONS } from "../lib/chat-instructions.ts";

type Part = UIMessage["parts"][number];
const step = { type: "step-start" } as Part;
const tool = (state: string, id: string) =>
  ({ type: "tool-pogoda", toolCallId: id, state, input: { miasto: "Kraków" }, output: {} }) as Part;
const user: UIMessage = { id: "u", role: "user", parts: [{ type: "text", text: "pogoda?" }] };

test("stop: zakończone narzędzia zostają, przerwane znikają", () => {
  const ai: UIMessage = { id: "a", role: "assistant", parts: [step, tool("output-available", "1"), step, tool("input-available", "2")] };
  const [, cleaned] = prepareHistory([user, ai]);
  assert.deepEqual(cleaned.parts, [step, tool("output-available", "1"), step]);
});

test("stop: dymek agenta bez żadnej treści nie idzie do modelu", () => {
  const empty: UIMessage = { id: "a", role: "assistant", parts: [step, tool("input-streaming", "1")] };
  assert.deepEqual(prepareHistory([user, empty]), [user]);
});

test("stop: błąd narzędzia to zakończone wywołanie — model ma go widzieć", () => {
  const ai: UIMessage = { id: "a", role: "assistant", parts: [step, tool("output-error", "1")] };
  assert.equal(prepareHistory([user, ai])[1].parts.length, 2);
});

test("stop: przerwana odpowiedź idzie do modelu ze znacznikiem, nawet gdy nic nie zdążyła", () => {
  const stopped: UIMessage<{ stoppedByUser?: boolean }> = {
    id: "a",
    role: "assistant",
    metadata: { stoppedByUser: true },
    parts: [step, tool("input-available", "1")],
  };
  const next: UIMessage = { id: "u2", role: "user", parts: [{ type: "text", text: "Która godzina w Tokio?" }] };
  const history = prepareHistory([user, stopped, next]);
  // Między pytaniami zostaje odpowiedź agenta — model nie widzi dwóch pytań pod rząd.
  assert.deepEqual(history.map((m) => m.role), ["user", "assistant", "user"]);
  assert.deepEqual(history[1].parts, [step, { type: "text", text: STOPPED_BY_USER_NOTE }]);
});

test("instrukcja: przerwanego zadania nie dokańczamy bez wyraźnej prośby", () => {
  assert.ok(STUDIO_NOVA_INSTRUCTIONS.includes(`znacznikiem ${STOPPED_BY_USER_NOTE}`));
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /Nie wracaj do tamtego zadania/);
  // „kontynuuj” po innym pytaniu jest niejednoznaczne — dopytanie zamiast wznawiania.
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /samo „kontynuuj” — nie zgaduj, tylko dopytaj/);
});
