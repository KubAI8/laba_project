import { z } from "zod";
import type { AnalysisFailure } from "./analysis.ts";

// Schemat odczytu dokumentu ze zdjęcia. Płaski obiekt zamiast discriminatedUnion:
// unia daje "anyOf" w korzeniu JSON Schema, którego część dostawców structured output nie przyjmuje.
// Dlatego: pole `typ` + cztery sekcje, z których wypełniona jest tylko pasująca, reszta = null.
// Wszystkie pola są wymagane, a brak danych to null — tego wymaga tryb strict structured output.

const unreadable = "null, gdy nieczytelne lub brak na dokumencie — nie zgaduj";
const text = () => z.string().nullable().describe(unreadable);
const amount = () => z.number().nullable().describe(`Kwota jako liczba (np. 12.5); ${unreadable}`);
const date = () => z.string().nullable().describe(`Data w formacie RRRR-MM-DD; ${unreadable}`);

const position = z
  .object({ nazwa: text(), ilosc: z.number().nullable().describe(unreadable), cena: amount() })
  .strict();
const company = z.object({ nazwa: text(), nip: text() }).strict();

const receipt = z
  .object({
    sprzedawca: text(),
    nip: text(),
    data: date(),
    pozycje: z.array(position),
    suma: amount(),
    waluta: text(),
  })
  .strict();

const invoice = z
  .object({
    numer: text(),
    data_wystawienia: date(),
    termin_platnosci: date(),
    sprzedawca: company,
    nabywca: company,
    pozycje: z.array(position),
    netto: amount(),
    vat: amount(),
    brutto: amount(),
    waluta: text(),
  })
  .strict();

const form = z
  .object({
    tytul: text(),
    pola: z.array(z.object({ etykieta: z.string(), wartosc: text() }).strict()),
  })
  .strict();

const businessCard = z
  .object({
    imie_nazwisko: text(),
    firma: text(),
    stanowisko: text(),
    telefon: text(),
    email: text(),
    adres: text(),
  })
  .strict();

export const DOCUMENT_TYPES = ["paragon", "faktura", "formularz", "wizytowka", "nieznany"] as const;
type DocumentType = (typeof DOCUMENT_TYPES)[number];
const SECTIONS = ["paragon", "faktura", "formularz", "wizytowka"] as const;

export const documentSchema = z
  .object({
    typ: z.enum(DOCUMENT_TYPES).describe("Rodzaj dokumentu; nieznany, gdy zdjęcie nie jest żadnym z nich"),
    pewnosc: z.enum(["wysoka", "srednia", "niska"]).describe("Jak czytelny był dokument"),
    uwagi: z.string().nullable().describe("Krótko: co było nieczytelne lub niepewne; null, gdy nic"),
    paragon: receipt.nullable(),
    faktura: invoice.nullable(),
    formularz: form.nullable(),
    wizytowka: businessCard.nullable(),
  })
  .strict();

export type ExtractedDocument = z.infer<typeof documentSchema>;
export type ExtractResult =
  | { ok: true; dokument: ExtractedDocument; modelId?: string; cost?: { costUsd: number; tokens: number } }
  | AnalysisFailure;

function fail(message: string): AnalysisFailure {
  return { ok: false, code: "invalid_value", message, status: 502 };
}

// Walidacja na serwerze, niezależna od SDK: schemat + spójność `typ` z wypełnioną sekcją.
export function validateDocument(raw: unknown): ExtractResult {
  const parsed = documentSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue.path.join(".") || "(całość)";
    if (issue.code === "unrecognized_keys") {
      return fail(`Odczyt zawiera niedozwolone pole: ${issue.keys.join(", ")}.`);
    }
    return fail(`Odczyt dokumentu ma błąd w polu "${field}" (${issue.message}).`);
  }

  const doc = parsed.data;
  const filled = SECTIONS.filter((section) => doc[section] !== null);
  const expected: DocumentType[] = doc.typ === "nieznany" ? [] : [doc.typ];
  if (filled.length !== expected.length || filled.some((section) => section !== doc.typ)) {
    return fail(`Typ dokumentu "${doc.typ}" nie zgadza się z wypełnionymi danymi (${filled.join(", ") || "brak"}).`);
  }
  return { ok: true, dokument: doc };
}
