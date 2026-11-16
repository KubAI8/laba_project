import { tool } from "ai";
import { z } from "zod";
import { getWarsawTime } from "./current-time.ts";

// Tabela A NBP = kursy średnie. Odpowiedź: { code, currency, rates: [{ no, effectiveDate, mid }] }.
const NBP_URL = "https://api.nbp.pl/api/exchangerates/rates/a";
const TIMEOUT_MS = 5000;

const nbpResponseSchema = z.object({
  code: z.string(),
  currency: z.string(),
  rates: z.array(z.object({ effectiveDate: z.string(), mid: z.number() })).min(1),
});

function fetchedAt() {
  const { data, godzina } = getWarsawTime();
  return `${data} ${godzina}`;
}

// `fetchFn` jako parametr — w testach podmieniamy sieć na udawane odpowiedzi.
export async function getNbpRate(code: string, fetchFn: typeof fetch = fetch) {
  const waluta = code.toUpperCase();
  let response: Response;
  try {
    response = await fetchFn(`${NBP_URL}/${waluta.toLowerCase()}/?format=json`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { blad: "Serwis NBP nie odpowiada. Spróbuj ponownie za chwilę.", waluta, pobrano: fetchedAt() };
  }

  // 404 = NBP nie publikuje tej waluty w tabeli A (albo nie ma jeszcze dzisiejszej tabeli).
  if (response.status === 404) {
    return { blad: `NBP nie publikuje kursu średniego dla waluty ${waluta}.`, waluta, pobrano: fetchedAt() };
  }
  if (!response.ok) {
    return { blad: `Serwis NBP zwrócił błąd (${response.status}).`, waluta, pobrano: fetchedAt() };
  }

  const parsed = nbpResponseSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) {
    return { blad: "Serwis NBP zwrócił dane w nieoczekiwanym formacie.", waluta, pobrano: fetchedAt() };
  }

  const [rate] = parsed.data.rates;
  return {
    waluta: parsed.data.code,
    nazwa: parsed.data.currency,
    kursSredniPLN: rate.mid,
    dataTabeliNBP: rate.effectiveDate,
    pobrano: fetchedAt(),
  };
}

export const kursyWalut = tool({
  description:
    "Pobiera aktualny średni kurs waluty w złotych (PLN) z Narodowego Banku Polskiego (tabela A). " +
    "Użyj, gdy klient pyta o kurs waluty albo chce przeliczyć cenę z PLN na inną walutę lub odwrotnie. " +
    "W odpowiedzi podaj kurs, datę tabeli NBP i zaznacz, że to kurs średni NBP. Nie podawaj kursów z pamięci.",
  inputSchema: z.object({
    waluta: z
      .string()
      .regex(/^[A-Za-z]{3}$/)
      .describe("Trzyliterowy kod waluty ISO 4217, np. EUR, USD, GBP, CHF."),
  }),
  execute: async ({ waluta }) => getNbpRate(waluta),
});
