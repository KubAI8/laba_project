import { tool } from "ai";
import { z } from "zod";
import { CONSULTATION_PRICE_PLN } from "./studio-nova.ts";

// Liczymy w kodzie, nie w modelu — modele mylą się w mnożeniu. Bez rabatów: firma ich nie udostępniła.
export function calculatePrice(liczbaKonsultacji: number) {
  return {
    liczbaKonsultacji,
    cenaZaKonsultacjePLN: CONSULTATION_PRICE_PLN,
    sumaBruttoPLN: liczbaKonsultacji * CONSULTATION_PRICE_PLN,
    uwaga: "Cena cennikowa bez rabatów. Ofertę dla grupy potwierdza pracownik.",
  };
}

export const policzCene = tool({
  description:
    "Liczy łączną cenę brutto w PLN za podaną liczbę konsultacji online Studio Nova (45 minut każda). " +
    "Użyj, gdy klient pyta, ile zapłaci za kilka konsultacji lub za grupę osób. Nie licz ceny samodzielnie. " +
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
