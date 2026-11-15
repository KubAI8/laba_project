// Testy walidacji na danych lokalnych — bez wywoływania modelu.
// Uruchom: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { APICallError, NoObjectGeneratedError, RetryError } from "ai";
import {
  checkModelResponse,
  describeAnalysisError,
  isFailure,
  validateAnalysisText,
} from "../lib/analysis.ts";

const valid = {
  category: "billing",
  priority: "normal",
  draft: "Dziękujemy za wiadomość. Sprawę zwrotu przekażemy pracownikowi.",
  needs_review: true,
};

function codeOf(text: string | undefined, finishReason = "stop") {
  const result = checkModelResponse(text, finishReason);
  return isFailure(result) ? result.code : "ok";
}

test("poprawny wynik przechodzi bez zmian", () => {
  const result = validateAnalysisText(JSON.stringify(valid));
  assert.deepEqual(result, { ok: true, analysis: valid });
});

test("needs_review=false nadal jest poprawnym szkicem", () => {
  assert.equal(codeOf(JSON.stringify({ ...valid, needs_review: false })), "ok");
});

test("brak pola", () => {
  const { needs_review, ...rest } = valid;
  const result = validateAnalysisText(JSON.stringify(rest));
  assert.equal(result.ok, false);
  assert.equal(isFailure(result) && result.code, "missing_field");
  assert.match(isFailure(result) ? result.message : "", /needs_review/);
});

test("zły typ: needs_review jako string", () => {
  assert.equal(codeOf(JSON.stringify({ ...valid, needs_review: "true" })), "wrong_type");
});

test("zły typ: draft jako liczba", () => {
  assert.equal(codeOf(JSON.stringify({ ...valid, draft: 42 })), "wrong_type");
});

test("zły typ: wynik nie jest obiektem", () => {
  assert.equal(codeOf(JSON.stringify([valid])), "wrong_type");
  assert.equal(codeOf("null"), "wrong_type");
});

test("niedozwolona kategoria", () => {
  assert.equal(codeOf(JSON.stringify({ ...valid, category: "complaint" })), "invalid_category");
});

test("niedozwolony priorytet", () => {
  assert.equal(codeOf(JSON.stringify({ ...valid, priority: "urgent" })), "invalid_value");
});

test("dodatkowe pole", () => {
  const result = validateAnalysisText(JSON.stringify({ ...valid, discount: "10%" }));
  assert.equal(isFailure(result) && result.code, "extra_field");
  assert.match(isFailure(result) ? result.message : "", /discount/);
});

test("pusty szkic nie udaje poprawnego wyniku", () => {
  assert.equal(codeOf(JSON.stringify({ ...valid, draft: "   " })), "empty_draft");
});

test("odmowa: pusta odpowiedź, tekst zamiast JSON, filtr treści", () => {
  assert.equal(codeOf(""), "empty_response");
  assert.equal(codeOf(undefined), "empty_response");
  assert.equal(codeOf("Przykro mi, nie mogę pomóc."), "not_json");
  assert.equal(codeOf(JSON.stringify(valid), "content-filter"), "refusal");
});

test("przerwana odpowiedź jest odrzucana, nawet gdy JSON jest kompletny", () => {
  const cut = JSON.stringify(valid).slice(0, 40);
  assert.equal(codeOf(cut), "not_json");
  assert.equal(codeOf(cut, "length"), "interrupted");
  assert.equal(codeOf(JSON.stringify(valid), "length"), "interrupted");
  assert.equal(codeOf(JSON.stringify(valid), "interrupted"), "interrupted");
});

// --- błędy SDK / dostawcy, zbudowane lokalnie ---

const meta = {
  response: { id: "test", timestamp: new Date(0), modelId: "test-model" },
  usage: {} as never,
};

function apiError(statusCode: number, responseBody = "") {
  return new APICallError({
    message: `HTTP ${statusCode}`,
    url: "https://openrouter.ai/api/v1/chat/completions",
    requestBodyValues: {},
    statusCode,
    responseBody,
  });
}

test("NoObjectGeneratedError: dodatkowe pole rozpoznane z tekstu modelu", () => {
  const error = new NoObjectGeneratedError({
    ...meta,
    text: JSON.stringify({ ...valid, extra: 1 }),
    finishReason: "stop",
  });
  assert.equal(describeAnalysisError(error).code, "extra_field");
});

test("NoObjectGeneratedError: ucięta odpowiedź", () => {
  const error = new NoObjectGeneratedError({ ...meta, text: '{"categ', finishReason: "length" });
  assert.equal(describeAnalysisError(error).code, "interrupted");
});

test("model bez structured output → czytelny komunikat o konfiguracji", () => {
  const error = apiError(
    404,
    '{"error":{"message":"No endpoints found that can handle the requested parameters."}}',
  );
  const result = describeAnalysisError(error);
  assert.equal(result.code, "unsupported_model");
  assert.match(result.message, /OPENROUTER_MODEL/);
});

test("błąd dostawcy opakowany w RetryError", () => {
  const error = new RetryError({
    message: "retry",
    reason: "maxRetriesExceeded",
    errors: [apiError(500), apiError(429)],
  });
  const result = describeAnalysisError(error);
  assert.equal(result.code, "provider_error");
  assert.equal(result.status, 429);
});

test("błędny klucz i brak środków", () => {
  assert.match(describeAnalysisError(apiError(401)).message, /OPENROUTER_API_KEY/);
  assert.match(describeAnalysisError(apiError(402)).message, /środków/);
});

test("przekroczony czas → przerwana analiza", () => {
  const result = describeAnalysisError(new DOMException("timeout", "TimeoutError"));
  assert.equal(result.code, "interrupted");
});

test("nieznany błąd nie zamienia się w wynik", () => {
  const result = describeAnalysisError(new Error("coś innego"));
  assert.equal(result.ok, false);
  assert.equal(result.code, "provider_error");
});
