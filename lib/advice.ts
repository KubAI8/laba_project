import { tool } from "ai";
import { z } from "zod";
import { fetchedAt } from "./current-time.ts";
import { fetchJson } from "./fetch-json.ts";

// Advice Slip, bez klucza:
// - GET /advice → { slip: { id, advice } } (losowa; serwis trzyma ją w cache ok. 2 s),
// - GET /advice/search/{słowo} → { total_results, slips: [{ id, advice }] }
//   albo, gdy nic nie pasuje, HTTP 200 z { message: { type: "notice", text } }.
const ADVICE_URL = "https://api.adviceslip.com/advice";

const randomSchema = z.object({ slip: z.object({ id: z.number(), advice: z.string() }) });
const searchSchema = z.object({ slips: z.array(z.object({ id: z.number(), advice: z.string() })).min(1) });

const OFFLINE = "Serwis rad (adviceslip.com) nie odpowiada — wszechświat milczy. Spróbuj za chwilę.";

export async function getAdvice(topic: string | undefined, fetchFn: typeof fetch = fetch, random: () => number = Math.random) {
  if (topic) {
    const found = await fetchJson(`${ADVICE_URL}/search/${encodeURIComponent(topic)}`, fetchFn);
    if (found.status === null) return { blad: OFFLINE, pobrano: fetchedAt() };
    const slips = searchSchema.safeParse(found.data).data?.slips;
    if (slips) {
      const slip = slips[Math.floor(random() * slips.length)];
      return { rada: slip.advice, temat: topic, pasujeDoTematu: true, zrodlo: "Advice Slip (adviceslip.com)", pobrano: fetchedAt() };
    }
    // Brak rady na ten temat — dajemy losową i mówimy o tym wprost.
  }
  const result = await fetchJson(ADVICE_URL, fetchFn);
  if (!result.ok) {
    return { blad: result.status === null ? OFFLINE : `Serwis rad zwrócił błąd (${result.status}).`, pobrano: fetchedAt() };
  }
  const parsed = randomSchema.safeParse(result.data);
  if (!parsed.success) return { blad: "Serwis rad zwrócił dane w nieoczekiwanym formacie.", pobrano: fetchedAt() };
  return {
    rada: parsed.data.slip.advice,
    temat: topic ?? null,
    pasujeDoTematu: false,
    zrodlo: "Advice Slip (adviceslip.com)",
    pobrano: fetchedAt(),
  };
}

export const radaNaDzis = tool({
  description:
    "Losuje jedną krótką radę życiową (po angielsku), opcjonalnie na temat podany jednym angielskim słowem. " +
    "Użyj, gdy użytkownik prosi o radę na dziś, motywację albo „coś mądrego”. " +
    "Przetłumacz radę na polski i krótko, z lekkim humorem, odnieś ją do sytuacji użytkownika. " +
    "Jeśli pasujeDoTematu = false, rada jest losowa — nie udawaj, że dotyczy tematu. Nie wymyślaj rad z pamięci.",
  inputSchema: z.object({
    temat: z
      .string()
      .trim()
      .regex(/^[A-Za-z]{2,30}$/, "Jedno angielskie słowo, same litery.")
      .optional()
      .describe("Opcjonalny temat jako JEDNO angielskie słowo, np. work, money, love, time. Pomiń, gdy rada ma być losowa."),
  }),
  execute: async ({ temat }) => getAdvice(temat),
});
