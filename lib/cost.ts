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
