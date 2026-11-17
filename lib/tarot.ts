import { tool } from "ai";
import { z } from "zod";
import { fetchedAt } from "./current-time.ts";
import { fetchJson } from "./fetch-json.ts";

// tarotapi.dev, bez klucza: GET /api/v1/cards/random?n=N → { nhits, cards: [{ name, type, meaning_up, meaning_rev, desc, ... }] }.
// Pole desc (długi esej) pomijamy — zjada tokeny, a agentowi wystarczy znaczenie.
const TAROT_URL = "https://tarotapi.dev/api/v1/cards/random";

const tarotSchema = z.object({
  cards: z
    .array(z.object({ name: z.string(), type: z.string(), meaning_up: z.string(), meaning_rev: z.string() }))
    .min(1),
});

const SPREADS: Record<number, string[]> = {
  1: ["karta dnia"],
  3: ["przeszłość", "teraźniejszość", "przyszłość"],
};

// random wstrzykiwany, żeby test mógł ustalić, czy karta wypadła odwrócona.
export async function drawTarot(count: 1 | 3, fetchFn: typeof fetch = fetch, random: () => number = Math.random) {
  const result = await fetchJson(`${TAROT_URL}?n=${count}`, fetchFn);
  if (!result.ok) {
    const blad =
      result.status === null
        ? "Talia tarota (tarotapi.dev) nie odpowiada — karty się zacięły. Spróbuj za chwilę."
        : `Serwis tarota zwrócił błąd (${result.status}).`;
    return { blad, pobrano: fetchedAt() };
  }
  const parsed = tarotSchema.safeParse(result.data);
  if (!parsed.success || parsed.data.cards.length !== count) {
    return { blad: "Serwis tarota zwrócił dane w nieoczekiwanym formacie.", pobrano: fetchedAt() };
  }
  return {
    karty: parsed.data.cards.map((card, i) => {
      const odwrocona = random() < 0.5;
      return {
        pozycja: SPREADS[count][i],
        nazwa: card.name,
        arkana: card.type === "major" ? "wielkie" : "małe",
        odwrocona,
        znaczenie: odwrocona ? card.meaning_rev : card.meaning_up,
      };
    }),
    uwaga: "Tarot dla zabawy i inspiracji — to nie jest porada ani prognoza.",
    zrodlo: "tarotapi.dev (talia Ridera–Waite’a)",
    pobrano: fetchedAt(),
  };
}

export const kartaDnia = tool({
  description:
    "Losuje karty tarota (z prawdziwej talii, z możliwością karty odwróconej) i podaje ich znaczenie po angielsku. " +
    "Użyj tylko, gdy użytkownik sam prosi o tarota, wróżbę, kartę dnia albo „co mówią karty”. " +
    "1 karta = karta dnia; 3 karty = przeszłość, teraźniejszość, przyszłość. " +
    "Przetłumacz nazwę i znaczenie na polski, odpowiedz z humorem i zawsze zaznacz, że to zabawa, a nie porada. " +
    "Nie wymyślaj kart z pamięci.",
  inputSchema: z.object({
    liczbaKart: z.literal([1, 3]).describe("1 = karta dnia, 3 = rozkład przeszłość/teraźniejszość/przyszłość."),
  }),
  execute: async ({ liczbaKart }) => drawTarot(liczbaKart),
});
