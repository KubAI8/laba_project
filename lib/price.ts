import { tool } from "ai";
import { z } from "zod";

// Stawka VAT dla usług (stała dla całego szablonu; cena jednostkowa przychodzi z bazy wiedzy, nie z kodu).
export const VAT_RATE = 0.23;

export type PriceKind = "brutto" | "netto";

// Rozbicie kwoty BRUTTO na netto i VAT, jak na fakturze liczonej od wartości brutto:
// VAT = brutto × 23/123 zaokrąglone do grosza, netto = brutto − VAT (suma zawsze się zgadza).
// Liczymy w groszach (liczby całkowite), żeby uniknąć błędów typu 0.1 + 0.2.
function splitGross(grossGrosze: number) {
  const vatGrosze = Math.round((grossGrosze * VAT_RATE) / (1 + VAT_RATE));
  return { netto: (grossGrosze - vatGrosze) / 100, vat: vatGrosze / 100, brutto: grossGrosze / 100 };
}

// Rozbicie kwoty NETTO na VAT i brutto: VAT = netto × 23% zaokrąglone do grosza, brutto = netto + VAT (suma zawsze się zgadza).
// Mnożymy przez 23 (a nie 0,23) i dzielimy przez 100 — na liczbach całkowitych połówki groszy nie psują zaokrąglenia.
function splitNet(nettoGrosze: number) {
  const vatGrosze = Math.round((nettoGrosze * Math.round(VAT_RATE * 100)) / 100);
  return { netto: nettoGrosze / 100, vat: vatGrosze / 100, brutto: (nettoGrosze + vatGrosze) / 100 };
}

// Wycena liczona w kodzie, nie w modelu: modele mylą się przy VAT i zaokrągleniach.
// Ważne: VAT z SUMY całego zamówienia, nie suma VAT-ów z pojedynczych sztuk (np. 7 × 121,95 = 853,65, a poprawnie 853,66).
// Cenę jednostkową (i to, czy jest netto, czy brutto) agent bierze z bazy wiedzy i podaje jako argument.
export function calculatePrice(ilosc: number, cenaJednostkowaPLN: number, rodzajCeny: PriceKind) {
  const unitGrosze = Math.round(cenaJednostkowaPLN * 100);
  const split = rodzajCeny === "netto" ? splitNet : splitGross;
  const unit = split(unitGrosze);
  const total = split(unitGrosze * ilosc);
  return {
    ilosc,
    cenaJednostkowaPLN,
    rodzajCeny,
    stawkaVat: "23%",
    zaSztuke: { nettoPLN: unit.netto, vatPLN: unit.vat, bruttoPLN: unit.brutto },
    sumaNettoPLN: total.netto,
    sumaVatPLN: total.vat,
    sumaBruttoPLN: total.brutto,
    uwaga:
      "Cena z bazy wiedzy bez rabatów; VAT liczony od wartości całego zamówienia. " +
      "Ofertę dla grupy potwierdza pracownik.",
  };
}

export const policzCene = tool({
  description:
    "Wycena z cennika firmy: dla podanej ilości i ceny jednostkowej zwraca sumę netto, VAT 23% i brutto oraz rozbicie dla jednej sztuki, " +
    "z zaokrągleniem jak na fakturze. Cenę jednostkową i to, czy jest netto, czy brutto, najpierw ustal w bazie wiedzy (searchKnowledge) — " +
    "nie zgaduj ich. Użyj zawsze, gdy podajesz kwotę za więcej niż jedną sztukę, kwotę netto lub VAT albo przygotowujesz ofertę — " +
    "nie licz tego samodzielnie, nawet jeśli mnożenie wydaje się proste. Do przeliczenia na inną walutę użyj potem narzędzia waluty.",
  inputSchema: z.object({
    ilosc: z.number().int().min(1).max(100).describe("Ilość (np. 8 osób po jednej konsultacji = 8)."),
    cenaJednostkowaPLN: z
      .number()
      .positive()
      .max(1_000_000)
      .describe("Cena jednej sztuki w złotych, dokładnie tak, jak podaje ją baza wiedzy."),
    rodzajCeny: z.enum(["netto", "brutto"]).describe("Czy cena z bazy wiedzy jest ceną netto, czy brutto."),
  }),
  execute: async ({ ilosc, cenaJednostkowaPLN, rodzajCeny }) => calculatePrice(ilosc, cenaJednostkowaPLN, rodzajCeny),
});
