// Sprawdzenie z lekcji: walidacja + atrapa modelu, bez wywoływania prawdziwego modelu.
// Uruchom: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { MockLanguageModelV4 } from "ai/test";
import { checkModelResponse, isFailure } from "../lib/analysis.ts";
import { analysisResponse, analyzeMessage } from "../lib/analyze.ts";

// Ta sama funkcja, której używa endpoint (lib/analyze.ts → checkModelResponse).
function validate(raw: unknown) {
  return checkModelResponse(JSON.stringify(raw), "stop");
}

const lessonResult = {
  category: "sales",
  priority: "normal",
  draft: "Dzień dobry, konsultacja online trwa 45 minut i kosztuje 150 zł brutto.",
  needs_review: false,
};

test("1. poprawny wynik z lekcji przechodzi", (t) => {
  const result = validate(lessonResult);
  t.diagnostic(JSON.stringify(result));
  assert.deepEqual(result, { ok: true, analysis: lessonResult });
});

const rejected: Array<[string, unknown, string]> = [
  ["2. brak pola draft", { ...lessonResult, draft: undefined }, "missing_field"],
  ['3. needs_review jako tekst "false"', { ...lessonResult, needs_review: "false" }, "wrong_type"],
  ["4. category = marketing", { ...lessonResult, category: "marketing" }, "invalid_category"],
  ["5. dodatkowe pole send_now", { ...lessonResult, send_now: true }, "extra_field"],
];

for (const [name, raw, code] of rejected) {
  test(`${name} → odrzucony`, (t) => {
    const result = validate(raw);
    assert.ok(isFailure(result), "wynik nie może przejść walidacji");
    t.diagnostic(`${result.code}: ${result.message}`);
    assert.equal(result.code, code);
  });
}

// --- atrapa modelu: ta sama ścieżka co endpoint (generateText + walidacja + odpowiedź HTTP) ---

function mockModel(text: string, finishReason: "stop" | "length") {
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text }],
      finishReason: { unified: finishReason, raw: finishReason },
      usage: {
        inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
        outputTokens: { total: 20, text: 20, reasoning: undefined },
      },
      warnings: [],
    }),
  });
}

async function runWithMock(t: { mock: { method: Function }; diagnostic: (m: string) => void }, model: MockLanguageModelV4) {
  t.mock.method(console, "error", () => {}); // endpoint loguje błąd — w teście nie zaśmiecamy wyjścia
  const response = analysisResponse(await analyzeMessage(model, "Ile kosztuje konsultacja?"));
  const body = await response.json();
  t.diagnostic(`HTTP ${response.status} — ${body.message}`);
  return { status: response.status, body };
}

test("atrapa: model prosi o JSON zgodny ze schematem (structured output, nie tylko prompt)", async () => {
  const model = mockModel(JSON.stringify(lessonResult), "stop");
  await analyzeMessage(model, "Ile kosztuje konsultacja?");
  const format = model.doGenerateCalls[0].responseFormat;
  assert.equal(format?.type, "json");
  assert.equal(format?.type === "json" && (format.schema as { additionalProperties?: boolean }).additionalProperties, false);
});

test("atrapa: odmowa — zwykły tekst zamiast JSON", async (t) => {
  const { status, body } = await runWithMock(t, mockModel("Przykro mi, nie mogę pomóc w tej sprawie.", "stop"));
  assert.equal(status, 502);
  assert.equal(body.ok, false);
  assert.equal(body.code, "not_json");
  assert.equal(body.analysis, undefined);
});

test('atrapa: przerwana odpowiedź — ucięty JSON, finishReason "length"', async (t) => {
  const cut = JSON.stringify(lessonResult).slice(0, 45);
  const { status, body } = await runWithMock(t, mockModel(cut, "length"));
  assert.equal(status, 502);
  assert.equal(body.ok, false);
  assert.equal(body.code, "interrupted");
  assert.equal(body.analysis, undefined);
});
