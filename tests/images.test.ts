// Testy zabezpieczeń obrazów — bez wywoływania modelu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { APICallError, StreamProviderError } from "ai";
import { describeModelError, findInvalidImagePart, readImagePrompt } from "../lib/images.ts";

const withFile = (mediaType: string, url: string) => [
  { role: "user", parts: [{ type: "text", text: "co to?" }, { type: "file", mediaType, url }] },
];

test("zdjęcie: poprawny mały JPG przechodzi", () => {
  assert.equal(findInvalidImagePart(withFile("image/jpeg", "data:image/jpeg;base64,AAAA")), null);
});

test("zdjęcie: zły typ, zewnętrzny URL i za duży plik są odrzucane", () => {
  assert.match(String(findInvalidImagePart(withFile("application/pdf", "data:application/pdf;base64,AAAA"))), /JPG, PNG lub WEBP/);
  assert.match(String(findInvalidImagePart(withFile("image/png", "https://example.com/a.png"))), /bezpośrednio z przeglądarki/);
  const big = "data:image/png;base64," + "A".repeat(Math.ceil((4 * 1024 * 1024 * 4) / 3) + 8);
  assert.match(String(findInvalidImagePart(withFile("image/png", big))), /za duże/);
});

test("opis obrazu: pusty i dłuższy niż 500 znaków odrzucony", () => {
  assert.equal(readImagePrompt({ prompt: "  kot w kapeluszu  " }), "kot w kapeluszu");
  assert.equal(readImagePrompt({ prompt: "   " }), null);
  assert.equal(readImagePrompt({ prompt: "a".repeat(501) }), null);
  assert.equal(readImagePrompt({ prompt: 123 }), null);
});

test("błąd modelu: 404 daje zrozumiały komunikat po polsku", () => {
  const error = new APICallError({ message: "No endpoints found", url: "x", requestBodyValues: {}, statusCode: 404 });
  assert.match(describeModelError(error, "image"), /niedostępny/);
  const vision = new APICallError({ message: "No endpoints found that support image input", url: "x", requestBodyValues: {}, statusCode: 404 });
  assert.match(describeModelError(vision, "chat"), /nie obsługuje zdjęć/);
});

test("błąd modelu: brak połączenia z siecią to komunikat o internecie, nie o kluczu ani saldzie", () => {
  const timeout = new APICallError({
    message: "Cannot connect to API: Connect Timeout Error (attempted address: openrouter.ai:443, timeout: 10000ms)",
    url: "x",
    requestBodyValues: {},
  });
  const wrapped = Object.assign(new Error("Failed after 3 attempts."), { lastError: timeout });
  const dns = Object.assign(new TypeError("fetch failed"), { cause: new Error("getaddrinfo ENOTFOUND openrouter.ai") });
  for (const error of [timeout, wrapped, dns]) {
    const text = describeModelError(error, "chat");
    assert.match(text, /połączyć z OpenRouter.*internet/);
    assert.doesNotMatch(text, /klucz|saldo/);
  }
  assert.match(describeModelError(timeout, "image"), /wygenerować obraz.*internet/);
  // Inne błędy bez związku z siecią zachowują dotychczasowy komunikat.
  assert.match(describeModelError(new Error("coś innego"), "chat"), /Sprawdź klucz/);
});

test("błąd modelu: 429 w trakcie streamu (po narzędziu) to przeciążenie, nie zły klucz", () => {
  const error = new StreamProviderError({
    message: "google/gemini-3.8-flash is temporarily rate-limited upstream.",
    code: 429,
    statusCode: 429,
    isRetryable: true,
  });
  const text = describeModelError(error, "chat");
  assert.match(text, /przeciążony/);
  assert.doesNotMatch(text, /klucz/);
});
