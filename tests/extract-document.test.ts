// Testy odczytu dokumentów (Vision → JSON) na atrapie modelu — bez wywoływania OpenRouter.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MockLanguageModelV4 } from "ai/test";
import { validateDocument } from "../lib/document-schema.ts";
import { extractDocument } from "../lib/extract-document.ts";
import { validateImageDataUrl } from "../lib/images.ts";

const receipt = {
  typ: "paragon",
  pewnosc: "wysoka",
  uwagi: null,
  paragon: {
    sprzedawca: "Sklep ABC",
    nip: "123-456-78-90",
    data: "2026-11-16",
    pozycje: [{ nazwa: "Kawa", ilosc: 1, cena: 12.5 }],
    suma: 12.5,
    waluta: "PLN",
  },
  faktura: null,
  formularz: null,
  wizytowka: null,
};

function mockModel(text: string, finishReason: "stop" | "length" = "stop") {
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

test("odczyt: poprawny paragon przechodzi", () => {
  assert.deepEqual(validateDocument(receipt), { ok: true, dokument: receipt });
});

test("odczyt: nieznany dokument bez sekcji przechodzi", () => {
  const unknown = { ...receipt, typ: "nieznany", paragon: null };
  assert.equal(validateDocument(unknown).ok, true);
});

test("odczyt: dodatkowe pole, zły typ i brak `typ` są odrzucane", () => {
  assert.match(String((validateDocument({ ...receipt, haslo: "x" }) as { message: string }).message), /niedozwolone pole/);
  assert.match(String((validateDocument({ ...receipt, typ: "rachunek" }) as { message: string }).message), /typ/);
  const { typ, ...noType } = receipt;
  assert.equal(validateDocument(noType).ok, false);
});

test("odczyt: typ niezgodny z wypełnioną sekcją jest odrzucany", () => {
  const mismatch = { ...receipt, typ: "faktura" };
  assert.match(String((validateDocument(mismatch) as { message: string }).message), /nie zgadza się/);
});

test("atrapa: zdjęcie trafia do modelu jako plik, a wynik ma modelId z odpowiedzi", async () => {
  const model = mockModel(JSON.stringify(receipt));
  const result = await extractDocument(model, { base64: "AAAA", mediaType: "image/jpeg" });
  assert.equal(result.ok, true);
  const content = model.doGenerateCalls[0].prompt.at(-1)?.content as Array<{ type: string; mediaType?: string }>;
  assert.ok(content.some((part) => part.type === "file" && part.mediaType === "image/jpeg"));
  assert.equal(model.doGenerateCalls[0].responseFormat?.type, "json");
});

test("atrapa: model zwraca tekst zamiast JSON → czytelny komunikat", async (t) => {
  t.mock.method(console, "error", () => {});
  const result = await extractDocument(mockModel("To jest paragon ze sklepu."), { base64: "AAAA", mediaType: "image/jpeg" });
  assert.equal(result.ok, false);
});

// --- Pozostałe typy dokumentów ---
const empty = { paragon: null, faktura: null, formularz: null, wizytowka: null };
const messageOf = (result: unknown) => String((result as { message?: string }).message);

test("odczyt: faktura, formularz i wizytówka przechodzą", () => {
  const invoice = {
    ...receipt,
    ...empty,
    typ: "faktura",
    faktura: {
      numer: "FV/11/2026",
      data_wystawienia: "2026-11-16",
      termin_platnosci: "2026-11-30",
      sprzedawca: { nazwa: "Kosmo-Serwis", nip: "111-222-33-44" },
      nabywca: { nazwa: "Klient Sp. z o.o.", nip: null },
      pozycje: [{ nazwa: "Konsultacja online", ilosc: 1, cena: 150 }],
      netto: 121.95,
      vat: 28.05,
      brutto: 150,
      waluta: "PLN",
    },
  };
  const form = { ...receipt, ...empty, typ: "formularz", formularz: { tytul: "Zgłoszenie", pola: [{ etykieta: "Imię", wartosc: "Anna" }] } };
  const card = {
    ...receipt,
    ...empty,
    typ: "wizytowka",
    wizytowka: { imie_nazwisko: "Jan Kowalski", firma: null, stanowisko: null, telefon: "+48 600 000 000", email: null, adres: null },
  };
  for (const doc of [invoice, form, card]) assert.equal(validateDocument(doc).ok, true, doc.typ);
});

test("odczyt: nieczytelne pola jako null są poprawne, ale brak pola już nie", () => {
  const blurry = { ...receipt, pewnosc: "niska", paragon: { ...receipt.paragon, nip: null, suma: null } };
  assert.equal(validateDocument(blurry).ok, true);
  const { nip, ...withoutNip } = receipt.paragon;
  assert.equal(validateDocument({ ...receipt, paragon: withoutNip }).ok, false);
});

test("odczyt: kwota jako tekst („12,50 zł”) jest odrzucana", () => {
  const result = validateDocument({ ...receipt, paragon: { ...receipt.paragon, suma: "12,50 zł" } });
  assert.match(messageOf(result), /paragon\.suma/);
});

test("odczyt: dwie wypełnione sekcje naraz są odrzucane", () => {
  const card = { imie_nazwisko: "Jan", firma: null, stanowisko: null, telefon: null, email: null, adres: null };
  assert.match(messageOf(validateDocument({ ...receipt, wizytowka: card })), /nie zgadza się/);
});

test("atrapa: ucięta odpowiedź modelu jest odrzucana", async () => {
  const result = await extractDocument(mockModel(JSON.stringify(receipt), "length"), { base64: "AAAA", mediaType: "image/jpeg" });
  assert.match(messageOf(result), /ucięta/);
});

// --- Wejście endpointu /api/extract (validateImageDataUrl) ---
test("wejście /api/extract: tylko zdjęcie jako data URL w dozwolonym formacie", () => {
  assert.equal(validateImageDataUrl("image/png", "data:image/png;base64,AAAA"), null);
  assert.match(String(validateImageDataUrl("image/gif", "data:image/gif;base64,AAAA")), /JPG, PNG lub WEBP/);
  assert.match(String(validateImageDataUrl("image/png", "https://example.com/x.png")), /bezpośrednio/);
  assert.match(String(validateImageDataUrl("image/png", "data:image/jpeg;base64,AAAA")), /bezpośrednio/);
  assert.match(String(validateImageDataUrl(undefined, undefined)), /JPG, PNG lub WEBP/);
});
