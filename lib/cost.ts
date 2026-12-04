import { getNbpRate } from "./nbp-rates.ts";

// Koszt zapytań OpenRouter po stronie serwera. Formatowanie dla przeglądarki: cost-format.ts.
export type { Cost } from "./cost-format.ts";

// Koszt jednego kroku z providerMetadata.openrouter.usage.cost (brak = 0, np. przy atrapie modelu).
export function readOpenRouterCost(providerMetadata: unknown): number {
  const cost = (providerMetadata as { openrouter?: { usage?: { cost?: unknown } } } | undefined)?.openrouter?.usage?.cost;
  return typeof cost === "number" && Number.isFinite(cost) ? cost : 0;
}

// Kurs USD/PLN z NBP, zapamiętany na dzień tabeli — jedno zapytanie do NBP na wiele odpowiedzi.
let cachedRate: { fetchedOn: string; rate: number } | undefined;
export async function getUsdPlnRate(today = new Date().toISOString().slice(0, 10)): Promise<number | undefined> {
  if (cachedRate?.fetchedOn === today) return cachedRate.rate;
  const result = await getNbpRate("USD");
  if (!("kursSredniPLN" in result) || typeof result.kursSredniPLN !== "number") return cachedRate?.rate; // NBP nie odpowiada → wczorajszy kurs albo nic
  cachedRate = { fetchedOn: today, rate: result.kursSredniPLN };
  return cachedRate.rate;
}

// Licznik kosztów jednego żądania: podpinany jako `fetch` dostawcy OpenRouter, sumuje to, co OpenRouter sam podaje w każdej
// odpowiedzi (usage.cost, usage.total_tokens) — także z wielu kroków, embeddingów i odpowiedzi, które potem odrzuciliśmy.
// Niczego nie szacujemy z cennika. Tylko do zapytań bez strumienia (strumień czatu liczy lib/step-limit.ts).
export function createCostMeter(baseFetch: typeof fetch = (input, init) => fetch(input, init)) {
  let costUsd = 0;
  let tokens = 0;
  const meter: typeof fetch = async (input, init) => {
    const response = await baseFetch(input, init);
    const body = await response.clone().json().catch(() => null);
    if (typeof body?.usage?.cost === "number") costUsd += body.usage.cost;
    if (typeof body?.usage?.total_tokens === "number") tokens += body.usage.total_tokens;
    return response;
  };
  const spent = () => ({ costUsd, tokens });
  return { fetch: meter, spent, cost: async () => ({ ...spent(), usdPln: await getUsdPlnRate() }) };
}
