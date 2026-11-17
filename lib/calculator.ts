import { tool } from "ai";
import { z } from "zod";

// Kalkulator bez eval(): model podaje działanie z zamkniętej listy i liczby jako osobne argumenty.
// Wpisany tekst nigdy nie jest wykonywany jako kod — nie ma czego „wstrzyknąć”.
export const OPERATIONS = ["dodaj", "odejmij", "pomnoz", "podziel", "potega", "pierwiastek", "procent"] as const;
export type Operation = (typeof OPERATIONS)[number];

// Wynik zaokrąglony do 10 miejsc, żeby 0.1 + 0.2 dało 0.3, a nie 0.30000000000000004.
const tidy = (value: number) => Number(value.toFixed(10));

export function calculate(dzialanie: Operation, a: number, b?: number): { wynik: number } | { blad: string } {
  if (dzialanie === "pierwiastek") {
    return a < 0 ? { blad: "Nie da się policzyć pierwiastka kwadratowego z liczby ujemnej." } : { wynik: tidy(Math.sqrt(a)) };
  }
  if (b === undefined) return { blad: `Działanie „${dzialanie}” wymaga dwóch liczb — podaj też b.` };
  if (dzialanie === "podziel" && b === 0) return { blad: "Nie można dzielić przez zero." };

  const results: Record<Exclude<Operation, "pierwiastek">, number> = {
    dodaj: a + b,
    odejmij: a - b,
    pomnoz: a * b,
    podziel: a / b,
    potega: a ** b,
    procent: (a * b) / 100,
  };
  const wynik = results[dzialanie];
  // Np. 10 ** 400 = Infinity, (-8) ** 0.5 = NaN — lepiej powiedzieć to wprost niż zwrócić „nieskończoność”.
  if (!Number.isFinite(wynik)) return { blad: "Wynik jest za duży albo nie jest liczbą rzeczywistą." };
  return { wynik: tidy(wynik) };
}

export const kalkulator = tool({
  description:
    "Liczy dokładnie jedno działanie na liczbach: dodaj, odejmij, pomnoz, podziel, potega (a do potęgi b), " +
    "pierwiastek (pierwiastek kwadratowy z a, bez b), procent (b procent z a). " +
    "Użyj zawsze, gdy w odpowiedzi trzeba coś policzyć — nie licz w pamięci. Przy kilku działaniach wywołaj narzędzie kilka razy. " +
    "Do cen konsultacji i VAT użyj policzCene, do walut — waluty.",
  inputSchema: z.object({
    dzialanie: z.enum(OPERATIONS).describe("Rodzaj działania."),
    a: z.number().describe("Pierwsza liczba."),
    b: z.number().optional().describe("Druga liczba; pomiń przy pierwiastku."),
  }),
  execute: async ({ dzialanie, a, b }) => ({ dzialanie, a, b, ...calculate(dzialanie, a, b) }),
});
