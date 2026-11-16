import { tool } from "ai";
import { z } from "zod";
import { CONSULTATION_PRICE_PLN } from "./studio-nova.ts";

// Stawka VAT dla usług konsultacyjnych.
export const VAT_RATE = 0.23;

// Rozbicie kwoty BRUTTO na netto i VAT, jak na fakturze liczonej od wartości brutto:
// VAT = brutto × 23/123 zaokrąglone do grosza, netto = brutto − VAT (suma zawsze się zgadza).
// Liczymy w groszach (liczby całkowite), żeby uniknąć błędów typu 0.1 + 0.2.
function splitGross(grossGrosze: number) {
  const vatGrosze = Math.round((grossGrosze * VAT_RATE) / (1 + VAT_RATE));
  return { netto: (grossGrosze - vatGrosze) / 100, vat: vatGrosze / 100, brutto: grossGrosze / 100 };
}

// Wycena liczona w kodzie, nie w modelu: modele mylą się przy VAT i zaokrągleniach.
// Ważne: VAT z SUMY brutto, nie suma VAT-ów z pojedynczych sztuk (7 × 121,95 = 853,65, a poprawnie 853,66).
export function calculatePrice(liczbaKonsultacji: number) {
  const unitGrosze = Math.round(CONSULTATION_PRICE_PLN * 100);
  const unit = splitGross(unitGrosze);
  const total = splitGross(unitGrosze * liczbaKonsultacji);
  return {
    liczbaKonsultacji,
    cenaZaKonsultacjePLN: CONSULTATION_PRICE_PLN,
    stawkaVat: "23%",
    zaJednaKonsultacje: { nettoPLN: unit.netto, vatPLN: unit.vat, bruttoPLN: unit.brutto },
    sumaNettoPLN: total.netto,
    sumaVatPLN: total.vat,
    sumaBruttoPLN: total.brutto,
    uwaga:
      "Cena cennikowa bez rabatów; VAT liczony od wartości brutto całego zamówienia. " +
      "Ofertę dla grupy potwierdza pracownik.",
  };
}

export const policzCene = tool({
  description:
    "Wycena konsultacji online Studio Nova (45 min, cena cennikowa 150 zł brutto): dla podanej liczby konsultacji " +
    "zwraca sumę netto, VAT 23% i brutto oraz rozbicie dla jednej konsultacji, z zaokrągleniem jak na fakturze. " +
    "Użyj zawsze, gdy podajesz kwotę za więcej niż jedną konsultację, kwotę netto lub VAT albo przygotowujesz ofertę — " +
    "nie licz tego samodzielnie, nawet jeśli mnożenie wydaje się proste. " +
    "Do przeliczenia na inną walutę użyj potem narzędzia kursyWalut.",
  inputSchema: z.object({
    liczbaKonsultacji: z
      .number()
      .int()
      .min(1)
      .max(100)
      .describe("Liczba konsultacji (np. 8 osób po jednej konsultacji = 8)."),
  }),
  execute: async ({ liczbaKonsultacji }) => calculatePrice(liczbaKonsultacji),
});
