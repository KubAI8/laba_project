import { APICallError, StreamProviderError } from "ai";

// Wspólne limity dla przeglądarki (szybka informacja) i serwera (prawdziwa kontrola).
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const MAX_IMAGE_PROMPT_LENGTH = 500;
export const IMAGE_MODEL_ID = "google/gemini-3.1-flash-image-preview";

// Rozmiar pliku z data URL: base64 koduje 3 bajty w 4 znakach.
function dataUrlBytes(url: string): number {
  const base64 = url.slice(url.indexOf(",") + 1);
  return Math.floor((base64.length * 3) / 4);
}

// Jedno zdjęcie jako data URL: typ, format i rozmiar. Wspólne dla czatu i odczytu dokumentów.
export function validateImageDataUrl(mediaType: unknown, url: unknown): string | null {
  if (typeof mediaType !== "string" || !ALLOWED_IMAGE_TYPES.includes(mediaType)) {
    return "Dozwolone są tylko zdjęcia JPG, PNG lub WEBP.";
  }
  if (typeof url !== "string" || !url.startsWith(`data:${mediaType};base64,`)) {
    return "Zdjęcie musi być przesłane bezpośrednio z przeglądarki.";
  }
  if (dataUrlBytes(url) > MAX_IMAGE_BYTES) {
    return "Zdjęcie jest za duże. Maksymalny rozmiar to 4 MB.";
  }
  return null;
}

// Czat: przeglądarka może podesłać dowolną część "file", więc serwer sprawdza każdą.
export function findInvalidImagePart(messages: unknown): string | null {
  if (!Array.isArray(messages)) return null;
  for (const message of messages) {
    for (const part of message?.parts ?? []) {
      if (part?.type !== "file") continue;
      const problem = validateImageDataUrl(part.mediaType, part.url);
      if (problem) return problem;
    }
  }
  return null;
}

// Obraz: bierzemy wyłącznie tekst opisu, przycięty i ograniczony długością.
export function readImagePrompt(body: unknown): string | null {
  const prompt = (body as { prompt?: unknown } | null)?.prompt;
  if (typeof prompt !== "string") return null;
  const trimmed = prompt.trim();
  return trimmed === "" || trimmed.length > MAX_IMAGE_PROMPT_LENGTH ? null : trimmed;
}

const CONNECTION_ERROR = /connect timeout|ENOTFOUND|ECONNREFUSED|ECONNRESET|EAI_AGAIN|UND_ERR_CONNECT_TIMEOUT|fetch failed|cannot connect to api/i;

// Brak połączenia z siecią siedzi głęboko w łańcuchu błędów (RetryError → lastError → cause), więc przeglądamy go cały.
function isConnectionError(error: unknown, depth = 0): boolean {
  if (depth > 5 || typeof error !== "object" || error === null) return false;
  const { message, cause, lastError, errors } = error as {
    message?: unknown;
    cause?: unknown;
    lastError?: unknown;
    errors?: unknown;
  };
  if (typeof message === "string" && CONNECTION_ERROR.test(message)) return true;
  const nested = [cause, lastError, ...(Array.isArray(errors) ? errors : [])];
  return nested.some((inner) => isConnectionError(inner, depth + 1));
}

// Błędy OpenRouter zamieniamy na zdania po polsku. Szczegóły techniczne zostają w logu serwera.
export function describeModelError(error: unknown, kind: "chat" | "image"): string {
  const message = error instanceof Error ? error.message : String(error);
  // Brak sieci to nie problem z kluczem ani modelem — mówimy to wprost, żeby nikt nie szukał przyczyny w złym miejscu.
  if (isConnectionError(error)) {
    return kind === "image"
      ? "Nie udało się połączyć z OpenRouter, żeby wygenerować obraz. Sprawdź internet i spróbuj ponownie."
      : "Nie udało się połączyć z OpenRouter. Sprawdź internet i wyślij wiadomość ponownie.";
  }
  // Błąd przed startem odpowiedzi to APICallError; błąd w trakcie streamu (np. 429 w drugim kroku,
  // po wywołaniu narzędzia) przychodzi jako StreamProviderError — oba mają statusCode.
  if (APICallError.isInstance(error) || StreamProviderError.isInstance(error)) {
    const status = error.statusCode;
    if (status === 404 && /image|vision|modalit/i.test(message)) {
      return "Wybrany model czatu nie obsługuje zdjęć. Zmień OPENROUTER_MODEL na model z obsługą obrazów (np. Gemini).";
    }
    if (status === 404 || status === 400) {
      return kind === "image"
        ? "Model do generowania obrazów jest teraz niedostępny w OpenRouter. Spróbuj później."
        : "Model jest teraz niedostępny w OpenRouter. Sprawdź nazwę modelu albo spróbuj później.";
    }
    if (status === 402) return "Brak środków na koncie OpenRouter.";
    if (status === 429) return "Model jest chwilowo przeciążony (limit zapytań u dostawcy). Odczekaj kilkanaście sekund i wyślij wiadomość ponownie.";
    if (status !== undefined && status >= 500) return "Serwer modelu ma chwilowe problemy. Spróbuj za chwilę.";
  }
  return kind === "image"
    ? "Nie udało się wygenerować obrazu. Spróbuj inny opis albo spróbuj później."
    : "Model nie odpowiedział. Sprawdź klucz, nazwę modelu i saldo w OpenRouter.";
}
