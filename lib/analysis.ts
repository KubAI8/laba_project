import { z } from "zod";
import { APICallError, NoObjectGeneratedError, RetryError } from "ai";

// Schemat z materiałów warsztatowych. `.strict()` = "additionalProperties": false.
// Ten sam obiekt idzie do modelu (structured output) i służy do walidacji na serwerze.
export const analysisSchema = z
  .object({
    category: z
      .enum(["sales", "support", "billing", "unknown"])
      .describe(
        "sales = oferta i cena; support = problem techniczny; billing = płatność lub zwrot; unknown = brak rozpoznanej sprawy",
      ),
    priority: z
      .enum(["normal", "high"])
      .describe(
        "high tylko przy blokadzie opłaconego spotkania zaczynającego się w ciągu godziny; w pozostałych przypadkach normal",
      ),
    draft: z.string().describe("Szkic odpowiedzi do klienta, po polsku"),
    needs_review: z
      .boolean()
      .describe("true przy braku danych lub konieczności decyzji pracownika"),
  })
  .strict();

export type Analysis = z.infer<typeof analysisSchema>;

export type AnalysisErrorCode =
  | "empty_response"
  | "not_json"
  | "missing_field"
  | "wrong_type"
  | "invalid_category"
  | "invalid_value"
  | "extra_field"
  | "empty_draft"
  | "refusal"
  | "interrupted"
  | "unsupported_model"
  | "provider_error";

export type AnalysisFailure = {
  ok: false;
  code: AnalysisErrorCode;
  message: string;
  status: number;
};

export type AnalysisResult = { ok: true; analysis: Analysis } | AnalysisFailure;

// tsconfig ma "strict": false, więc TS nie zawęża unii po `ok` — stąd jawny type guard.
export function isFailure(result: AnalysisResult): result is AnalysisFailure {
  return result.ok === false;
}

function fail(code: AnalysisErrorCode, message: string, status = 502): AnalysisFailure {
  return { ok: false, code, message, status };
}

// Walidacja surowego tekstu od modelu. Zwraca błąd z konkretną przyczyną —
// nigdy nie "naprawia" wyniku domyślnymi wartościami.
export function validateAnalysisText(text: string | undefined): AnalysisResult {
  if (text === undefined || text.trim() === "") {
    return fail(
      "empty_response",
      "Model zwrócił pustą odpowiedź (możliwa odmowa). Spróbuj ponownie albo przeredaguj wiadomość.",
    );
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail(
      "not_json",
      "Model nie zwrócił poprawnego JSON — odpowiedź mogła zostać ucięta albo model odmówił w zwykłym tekście.",
    );
  }

  return validateAnalysis(raw);
}

export function validateAnalysis(raw: unknown): AnalysisResult {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return fail("wrong_type", "Wynik analizy nie jest obiektem JSON.");
  }

  const parsed = analysisSchema.safeParse(raw);
  if (!parsed.success) {
    // Pierwszy problem wystarczy, żeby odrzucić wynik; komunikat ma wskazać pole.
    const issue = parsed.error.issues[0];
    const field = String(issue.path[0] ?? "");

    if (issue.code === "unrecognized_keys") {
      return fail("extra_field", `Wynik zawiera niedozwolone pole: ${issue.keys.join(", ")}.`);
    }
    if (issue.code === "invalid_type" && !(field in raw)) {
      return fail("missing_field", `W wyniku brakuje pola "${field}".`);
    }
    if (issue.code === "invalid_value" && field === "category") {
      return fail(
        "invalid_category",
        `Niedozwolona kategoria: ${JSON.stringify((raw as Record<string, unknown>).category)}.`,
      );
    }
    if (issue.code === "invalid_value") {
      return fail(
        "invalid_value",
        `Niedozwolona wartość pola "${field}": ${JSON.stringify((raw as Record<string, unknown>)[field])}.`,
      );
    }
    return fail("wrong_type", `Pole "${field}" ma zły typ (${issue.message}).`);
  }

  // Schemat dopuszcza pusty string, ale pusty szkic to nie jest wynik do pokazania.
  if (parsed.data.draft.trim() === "") {
    return fail("empty_draft", "Model zwrócił pusty szkic odpowiedzi.");
  }

  return { ok: true, analysis: parsed.data };
}

// Ocena całej odpowiedzi modelu: najpierw powód zakończenia, potem treść.
// Ucięta odpowiedź jest odrzucana, nawet jeśli przypadkiem dałoby się ją sparsować.
export function checkModelResponse(text: string | undefined, finishReason: string | undefined): AnalysisResult {
  if (finishReason === "length") {
    return fail("interrupted", "Odpowiedź modelu została ucięta (limit długości). Wynik odrzucony.");
  }
  if (finishReason === "interrupted" || finishReason === "error") {
    return fail("interrupted", "Odpowiedź modelu została przerwana. Spróbuj ponownie.");
  }
  if (finishReason === "content-filter") {
    return fail("refusal", "Model odmówił analizy tej wiadomości (filtr treści).");
  }
  return validateAnalysisText(text);
}

// Tłumaczy błędy AI SDK / OpenRouter na komunikat dla użytkownika.
export function describeAnalysisError(error: unknown): AnalysisFailure {
  // generateText ponawia zapytania; właściwa przyczyna siedzi w lastError.
  if (RetryError.isInstance(error)) {
    return describeAnalysisError(error.lastError);
  }

  if (NoObjectGeneratedError.isInstance(error)) {
    const checked = checkModelResponse(error.text, error.finishReason);
    if (isFailure(checked)) return checked;
    return fail("provider_error", "Model zwrócił wynik, którego nie udało się zweryfikować.");
  }

  if (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) {
    return fail("interrupted", "Analiza została przerwana (przekroczony czas oczekiwania).", 504);
  }

  if (APICallError.isInstance(error)) {
    const body = error.responseBody ?? "";
    // OpenRouter z require_parameters zwraca 404, gdy żaden dostawca modelu nie obsługuje response_format.
    if (error.statusCode === 404 && /endpoints?.*(support|handle)/i.test(body)) {
      return fail(
        "unsupported_model",
        "Ustawiony model nie obsługuje structured output. Na openrouter.ai/models wybierz model z parametrem " +
          "„structured_outputs”, wpisz go w OPENROUTER_MODEL w .env.local i zrestartuj serwer.",
        501,
      );
    }
    if (error.statusCode === 401 || error.statusCode === 403) {
      return fail("provider_error", "OpenRouter odrzucił klucz API. Sprawdź OPENROUTER_API_KEY w .env.local.");
    }
    if (error.statusCode === 402) {
      return fail("provider_error", "Brak środków na koncie OpenRouter.");
    }
    if (error.statusCode === 429) {
      return fail("provider_error", "OpenRouter ogranicza liczbę zapytań. Odczekaj chwilę i spróbuj ponownie.", 429);
    }
    return fail("provider_error", `Błąd dostawcy modelu (HTTP ${error.statusCode ?? "?"}).`);
  }

  return fail("provider_error", "Nieoczekiwany błąd podczas analizy. Szczegóły w logach serwera.", 500);
}
