// Ceny modeli pobierane z OpenRouter (publiczna lista modeli, bez klucza i bez żadnych danych użytkowników): każdy model ma tam własną
// cenę tokenów wejścia i wyjścia. Panel /admin/dashboard liczy z nich SZACUNEK kosztu. Klucz to identyfikator modelu, taki jak w api_usage.model.
// Cena w odpowiedzi to USD za JEDEN token (tekst), przeliczamy ją na USD za milion. Wynik trzymamy w pamięci godzinę.
// Modelu, którego OpenRouter nie wymienia (albo gdy lista nie odpowiada), nie wyceniamy: panel pokazuje „brak danych”, a nie zero.
import type { ModelPrice } from "./model-prices.ts";

const SOURCES = ["https://openrouter.ai/api/v1/models", "https://openrouter.ai/api/v1/embeddings/models"];
const TTL_MS = 60 * 60 * 1000;
const TIMEOUT_MS = 6000;

type Listing = { data?: { id?: unknown; pricing?: { prompt?: unknown; completion?: unknown } }[] };

const perMillion = (value: unknown): number | null => {
  const perToken = typeof value === "string" || typeof value === "number" ? Number(value) : NaN;
  return Number.isFinite(perToken) && perToken >= 0 ? perToken * 1_000_000 : null;
};

// Z odpowiedzi OpenRouter wybiera modele z poprawną ceną wejścia (cena wyjścia, gdy jej brak — 0, np. embeddingi).
export function parsePrices(listing: unknown): Record<string, ModelPrice> {
  const prices: Record<string, ModelPrice> = {};
  for (const model of (listing as Listing | null)?.data ?? []) {
    if (typeof model?.id !== "string") continue;
    const input = perMillion(model.pricing?.prompt);
    if (input === null) continue;
    prices[model.id] = { inputPerMillion: input, outputPerMillion: perMillion(model.pricing?.completion) ?? 0 };
  }
  return prices;
}

let cache: { at: number; prices: Record<string, ModelPrice> } | null = null;

// Ceny z OpenRouter albo null, gdy nie udało się ich pobrać (wtedy panel pokazuje „brak danych”).
export async function loadOpenRouterPrices(
  now: number = Date.now(),
  fetchImpl: typeof fetch = (input, init) => fetch(input, init),
): Promise<Record<string, ModelPrice> | null> {
  if (cache && now - cache.at < TTL_MS) return cache.prices;
  const prices: Record<string, ModelPrice> = {};
  let any = false;
  for (const url of SOURCES) {
    try {
      const response = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`OpenRouter: ${response.status}`);
      Object.assign(prices, parsePrices(await response.json()));
      any = true;
    } catch (error) {
      console.warn("Nie udało się pobrać cen modeli z OpenRouter:", url, error instanceof Error ? error.message : error);
    }
  }
  if (!any) return cache?.prices ?? null; // wcześniejsze ceny lepsze niż nic
  cache = { at: now, prices };
  return prices;
}

// Do testów.
export function resetPriceCache() {
  cache = null;
}

// Gdy w api_usage jest model z końcówką (np. „:online”), cena bazowego modelu jest tą samą ceną tokenów.
export function priceFor(model: string | null, prices: Record<string, ModelPrice>): ModelPrice | undefined {
  if (!model) return undefined;
  return prices[model] ?? prices[model.split(":")[0]];
}
