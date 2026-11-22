// Narzędzie generujObraz: przeglądarka dostaje obraz, model tylko krótki tekst (toModelOutput).
import { test } from "node:test";
import assert from "node:assert/strict";
import { convertToModelMessages, generateText, isStepCount, type UIMessage } from "ai";
import { MockImageModelV4, MockLanguageModelV4 } from "ai/test";
import { createImageTool } from "../lib/image-tool.ts";

const PNG_1PX = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};

function imageModel() {
  return new MockImageModelV4({
    modelId: "google/gemini-3.1-flash-image-preview",
    doGenerate: async () => ({
      images: [PNG_1PX],
      warnings: [],
      response: { timestamp: new Date(), modelId: "google/gemini-3.1-flash-image-preview", headers: {} },
    }),
  });
}

// Krok 1: model woła narzędzie. Krok 2: model pisze tekst (tu podglądamy, co dostał).
function chatModel() {
  let step = 0;
  return new MockLanguageModelV4({
    doGenerate: async () =>
      step++ === 0
        ? {
            content: [{ type: "tool-call", toolCallId: "c1", toolName: "generujObraz", input: JSON.stringify({ temat: "logo" }) }],
            finishReason: { unified: "tool-calls", raw: "tool_calls" },
            usage,
            warnings: [],
          }
        : {
            content: [{ type: "text", text: "Gotowe — logo Studio Nova." }],
            finishReason: { unified: "stop", raw: "stop" },
            usage,
            warnings: [],
          },
  });
}

test("generujObraz: przeglądarka dostaje obraz, model tylko „obraz wygenerowany”", async () => {
  const model = chatModel();
  const result = await generateText({
    model,
    prompt: "Zrób logo",
    tools: { generujObraz: createImageTool(imageModel(), () => "google/gemini-3.1-flash-image-preview-20261101") },
    stopWhen: isStepCount(5),
  });

  // Wynik narzędzia (to idzie do przeglądarki): pełny obraz, styl i ID modelu z API.
  const output = result.steps[0].toolResults[0].output as { url: string; modelId: string; style: string };
  assert.match(output.url, /^data:image\/png;base64,/);
  assert.equal(output.modelId, "google/gemini-3.1-flash-image-preview-20261101");
  assert.equal(output.style, "nexus · 1:1");

  // Drugie wywołanie modelu: wynik narzędzia to sam tekst, bez base64.
  const secondPrompt = JSON.stringify(model.doGenerateCalls[1].prompt);
  assert.match(secondPrompt, /obraz wygenerowany/);
  assert.doesNotMatch(secondPrompt, new RegExp(PNG_1PX.slice(0, 20)));
});

test("generujObraz: obraz z historii rozmowy też nie wraca do modelu", async () => {
  const history: UIMessage[] = [
    { id: "1", role: "user", parts: [{ type: "text", text: "Zrób logo" }] },
    {
      id: "2",
      role: "assistant",
      parts: [
        {
          type: "tool-generujObraz",
          toolCallId: "c1",
          state: "output-available",
          input: { temat: "logo" },
          output: { url: `data:image/png;base64,${PNG_1PX}`, mediaType: "image/png" },
        },
      ],
    },
  ];
  const tools = { generujObraz: createImageTool(imageModel()) };
  const modelMessages = JSON.stringify(await convertToModelMessages(history, { tools }));
  assert.match(modelMessages, /obraz wygenerowany/);
  assert.doesNotMatch(modelMessages, new RegExp(PNG_1PX.slice(0, 20)));
});

test("generujObraz: temat dłuższy niż 500 znaków jest odrzucany przez schemat", async () => {
  const schema = createImageTool(imageModel()).inputSchema as unknown as { safeParse: (v: unknown) => { success: boolean } };
  assert.equal(schema.safeParse({ temat: "a".repeat(501) }).success, false);
  assert.equal(schema.safeParse({ temat: "kot" }).success, true);
});
