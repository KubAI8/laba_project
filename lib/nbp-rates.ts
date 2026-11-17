import { tool } from "ai";
import { z } from "zod";
import { fetchedAt } from "./current-time.ts";

// Tabela A NBP = kursy średnie. Odpowiedź: { code, currency, rates: [{ no, effectiveDate, mid }] }.
const NBP_URL = "https://api.nbp.pl/api/exchangerates/rates/a";
const TIMEOUT_MS = 5000;

const nbpResponseSchema = z.object({
  code: z.string(),
  currency: z.string(),
  rates: z.array(z.object({ effectiveDate: z.string(), mid: z.number() })).min(1),
});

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

// Przeliczenie w groszach/centach z zaokrągleniem do 2 miejsc — jak w kantorze, nie 4,3999999.
const round2 = (value: number) => Math.round(value * 100) / 100;

export async function convertCurrency(
  code: string,
  kwota: number | undefined,
  kierunek: "naPLN" | "zPLN",
  fetchFn: typeof fetch = fetch,
) {
  if (code.toUpperCase() === "PLN") {
    return { blad: "PLN to złoty — kurs wobec złotego wynosi 1. Podaj inną walutę, np. EUR.", pobrano: fetchedAt() };
  }
  const rate = await getNbpRate(code, fetchFn);
  if ("blad" in rate || kwota === undefined) return rate;
  const wynik = kierunek === "naPLN" ? round2(kwota * rate.kursSredniPLN) : round2(kwota / rate.kursSredniPLN);
  return {
    ...rate,
    przeliczenie:
      kierunek === "naPLN"
        ? { kwota, z: rate.waluta, wynik, na: "PLN" }
        : { kwota, z: "PLN", wynik, na: rate.waluta },
  };
}

export const waluty = tool({
  description:
    "Pobiera aktualny średni kurs waluty wobec złotego (PLN) z Narodowego Banku Polskiego (tabela A) " +
    "i opcjonalnie przelicza kwotę. Użyj, gdy ktoś pyta o kurs waluty albo chce przeliczyć kwotę " +
    "z innej waluty na złote lub ze złotych na inną walutę. Przeliczenie zostaw narzędziu — nie mnoż samodzielnie. " +
    "W odpowiedzi podaj kurs, datę tabeli NBP i zaznacz, że to kurs średni NBP. Nie podawaj kursów z pamięci.",
  inputSchema: z.object({
    waluta: z
      .string()
      .regex(/^[A-Za-z]{3}$/)
      .describe("Trzyliterowy kod waluty ISO 4217, np. EUR, USD, GBP, CHF."),
    kwota: z.number().positive().max(1_000_000_000).optional().describe("Kwota do przeliczenia; pomiń, gdy pytanie dotyczy tylko kursu."),
    kierunek: z
      .enum(["naPLN", "zPLN"])
      .default("naPLN")
      .describe("naPLN: kwota jest w walucie, wynik w złotych. zPLN: kwota jest w złotych, wynik w walucie."),
  }),
  execute: async ({ waluta, kwota, kierunek }) => convertCurrency(waluta, kwota, kierunek),
});
