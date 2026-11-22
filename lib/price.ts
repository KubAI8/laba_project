import { tool } from "ai";
import { z } from "zod";

export type PriceKind = "brutto" | "netto";

// Stawka VAT nie jest wpisana w kodzie: agent bierze ją z bazy wiedzy firmy i podaje w procentach (np. 23, 8, 0 dla „bez VAT”).
// Gdy bazie jej nie ma, nie rozbijamy kwoty na netto, VAT i brutto — nie zgadujemy.

// Rozbicie kwoty BRUTTO na netto i VAT, jak na fakturze liczonej od wartości brutto:
// VAT = brutto × stawka / (100 + stawka) zaokrąglone do grosza, netto = brutto − VAT (suma zawsze się zgadza).
// Liczymy w groszach (liczby całkowite), żeby uniknąć błędów typu 0.1 + 0.2.
function splitGross(grossGrosze: number, vatPercent: number) {
  const vatGrosze = Math.round((grossGrosze * vatPercent) / (100 + vatPercent));
  return { netto: (grossGrosze - vatGrosze) / 100, vat: vatGrosze / 100, brutto: grossGrosze / 100 };
}

// Rozbicie kwoty NETTO na VAT i brutto: VAT = netto × stawka / 100 zaokrąglone do grosza, brutto = netto + VAT (suma zawsze się zgadza).
// Mnożymy przez stawkę w procentach i dzielimy przez 100 — na liczbach całkowitych połówki groszy nie psują zaokrąglenia.
function splitNet(nettoGrosze: number, vatPercent: number) {
  const vatGrosze = Math.round((nettoGrosze * vatPercent) / 100);
  return { netto: nettoGrosze / 100, vat: vatGrosze / 100, brutto: (nettoGrosze + vatGrosze) / 100 };
}

// Wycena liczona w kodzie, nie w modelu: modele mylą się przy VAT i zaokrągleniach.
// Ważne: VAT z SUMY całego zamówienia, nie suma VAT-ów z pojedynczych sztuk (np. 7 × 121,95 = 853,65, a poprawnie 853,66).
// Cenę jednostkową, to czy jest netto czy brutto, i stawkę VAT agent bierze z bazy wiedzy i podaje jako argumenty.
export function calculatePrice(ilosc: number, cenaJednostkowaPLN: number, rodzajCeny: PriceKind, stawkaVatProc?: number) {
  const unitGrosze = Math.round(cenaJednostkowaPLN * 100);

  if (stawkaVatProc === undefined) {
    return {
      ilosc,
      cenaJednostkowaPLN,
      rodzajCeny,
      stawkaVat: null,
      zaSztukePLN: unitGrosze / 100,
      sumaPLN: (unitGrosze * ilosc) / 100,
      uwaga:
        `W bazie nie podano stawki VAT, więc nie rozbijam kwoty na netto, VAT i brutto. To suma w formie z bazy (${rodzajCeny}). ` +
        "Nie podawaj drugiej formy ani nie zgaduj stawki — napisz, że baza nie podaje stawki VAT.",
    };
  }

  const split = rodzajCeny === "netto" ? splitNet : splitGross;
  const unit = split(unitGrosze, stawkaVatProc);
  const total = split(unitGrosze * ilosc, stawkaVatProc);
  return {
    ilosc,
    cenaJednostkowaPLN,
    rodzajCeny,
    stawkaVat: `${stawkaVatProc}%`,
    zaSztuke: { nettoPLN: unit.netto, vatPLN: unit.vat, bruttoPLN: unit.brutto },
    sumaNettoPLN: total.netto,
    sumaVatPLN: total.vat,
    sumaBruttoPLN: total.brutto,
    uwaga:
      "Cena z bazy wiedzy bez rabatów; VAT liczony od wartości całego zamówienia" +
      (stawkaVatProc === 0 ? " (stawka 0% — bez VAT)" : "") +
      ". Ofertę dla grupy potwierdza pracownik.",
  };
}

export const policzCene = tool({
  description:
    "Wycena z cennika firmy: dla podanej ilości i ceny jednostkowej zwraca sumę netto, VAT i brutto oraz rozbicie dla jednej sztuki, " +
    "z zaokrągleniem jak na fakturze. Cenę jednostkową, to czy jest netto, czy brutto, i stawkę VAT najpierw ustal w bazie wiedzy " +
    "(searchKnowledge) — nie zgaduj ich. Gdy bazie nie ma stawki VAT, pomiń stawkaVatProc: wtedy dostaniesz tylko sumę w formie z bazy. " +
    "Użyj zawsze, gdy podajesz kwotę za więcej niż jedną sztukę, kwotę netto lub VAT albo przygotowujesz ofertę — " +
    "nie licz tego samodzielnie, nawet jeśli mnożenie wydaje się proste. Do przeliczenia na inną walutę użyj potem narzędzia waluty.",
  inputSchema: z.object({
    ilosc: z.number().int().min(1).max(100).describe("Ilość (np. 8 osób po jednej konsultacji = 8)."),
    cenaJednostkowaPLN: z
      .number()
      .positive()
      .max(1_000_000)
      .describe("Cena jednej sztuki w złotych, dokładnie tak, jak podaje ją baza wiedzy."),
    rodzajCeny: z.enum(["netto", "brutto"]).describe("Czy cena z bazy wiedzy jest ceną netto, czy brutto."),
    stawkaVatProc: z
      .number()
      .min(0)
      .max(100)
      .optional()
      .describe("Stawka VAT w procentach, dokładnie jak podaje baza wiedzy (np. 23, 8, 0 dla „bez VAT”). Pomiń, gdy bazie nie ma stawki."),
  }),
  execute: async ({ ilosc, cenaJednostkowaPLN, rodzajCeny, stawkaVatProc }) =>
    calculatePrice(ilosc, cenaJednostkowaPLN, rodzajCeny, stawkaVatProc),
});
