// Etykiety narzędzi biorą się z części wiadomości — sprawdzamy, że po całym streamingu części narzędzi zostają.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isStepCount, readUIMessageStream, streamText, toUIMessageStream, type UIMessage } from "ai";
import { MockLanguageModelV4, convertArrayToReadableStream } from "ai/test";
import type { LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { dataZaDni } from "../lib/current-time.ts";
import { createChatMetadata } from "../lib/step-limit.ts";
import { toolSteps } from "../lib/tool-labels.ts";

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};

test("stream: po odpowiedzi tekstowej części narzędzi (etykiety) nadal są w wiadomości", async () => {
  let step = 0;
  const model = new MockLanguageModelV4({
    doStream: async () => ({
      stream: convertArrayToReadableStream<LanguageModelV4StreamPart>(
        step++ === 0
          ? [
              { type: "stream-start", warnings: [] },
              { type: "tool-call", toolCallId: "c1", toolName: "dataZaDni", input: JSON.stringify({ liczbaDni: 100 }) },
              { type: "finish", finishReason: { unified: "tool-calls", raw: "tool_calls" }, usage },
            ]
          : [
              { type: "stream-start", warnings: [] },
              { type: "text-start", id: "t" },
              { type: "text-delta", id: "t", delta: "To będzie środa." },
              { type: "text-end", id: "t" },
              { type: "finish", finishReason: { unified: "stop", raw: "stop" }, usage },
            ],
      ),
    }),
  });
  const result = streamText({ model, prompt: "x", tools: { dataZaDni }, stopWhen: isStepCount(5) });
  let last: UIMessage | undefined;
  for await (const message of readUIMessageStream({
    stream: toUIMessageStream({ stream: result.stream, messageMetadata: createChatMetadata(5) }),
  })) {
    last = message;
  }
  assert.ok(last);
  assert.deepEqual(toolSteps(last), [[{ name: "dataZaDni", count: 1 }]]);
  assert.ok(last.parts.some((p) => p.type === "text"));
});
