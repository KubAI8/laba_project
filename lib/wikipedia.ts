import { tool } from "ai";
import { z } from "zod";
import { fetchedAt } from "./current-time.ts";
import { fetchJson } from "./fetch-json.ts";

// Polska Wikipedia, bez klucza. Wikimedia wymaga przedstawienia się nagłówkiem User-Agent.
// 1) streszczenie: GET /api/rest_v1/page/summary/{tytuł} → { type, title, extract, content_urls.desktop.page }; brak hasła → 404,
// 2) gdy tytuł nie pasuje dokładnie: GET /w/api.php?action=query&list=search&srsearch=… → { query.search: [{ title }] }.
const WIKI = "https://pl.wikipedia.org";
const HEADERS = { "User-Agent": "laba-chatbot/0.1 (warsztaty Studio Nova)" };
const MAX_EXTRACT = 1200;

const summarySchema = z.object({
  type: z.string(),
  title: z.string(),
  extract: z.string(),
  content_urls: z.object({ desktop: z.object({ page: z.string() }) }),
});
const searchSchema = z.object({ query: z.object({ search: z.array(z.object({ title: z.string() })) }) });

const OFFLINE = "Wikipedia nie odpowiada. Spróbuj ponownie za chwilę.";

const summaryUrl = (title: string) => `${WIKI}/api/rest_v1/page/summary/${encodeURIComponent(title.replaceAll(" ", "_"))}`;

export async function getWikiSummary(topic: string, fetchFn: typeof fetch = fetch) {
  const base = { haslo: topic };
  let summary = await fetchJson(summaryUrl(topic), fetchFn, HEADERS);

  // Brak dokładnego hasła — szukamy najlepiej pasującego artykułu i bierzemy jego streszczenie.
  if (!summary.ok && summary.status === 404) {
    const params = new URLSearchParams({ action: "query", list: "search", srsearch: topic, srlimit: "1", format: "json" });
    const search = await fetchJson(`${WIKI}/w/api.php?${params}`, fetchFn, HEADERS);
    if (!search.ok) return { ...base, blad: search.status === null ? OFFLINE : `Wikipedia zwróciła błąd (${search.status}).`, pobrano: fetchedAt() };
    const found = searchSchema.safeParse(search.data).data?.query.search[0];
    if (!found) return { ...base, blad: `W polskiej Wikipedii nie ma hasła „${topic}”.`, pobrano: fetchedAt() };
    summary = await fetchJson(summaryUrl(found.title), fetchFn, HEADERS);
  }
  if (!summary.ok) {
    return { ...base, blad: summary.status === null ? OFFLINE : `Wikipedia zwróciła błąd (${summary.status}).`, pobrano: fetchedAt() };
  }

  const parsed = summarySchema.safeParse(summary.data);
  if (!parsed.success) return { ...base, blad: "Wikipedia zwróciła dane w nieoczekiwanym formacie.", pobrano: fetchedAt() };
  const { type, title, extract, content_urls } = parsed.data;
  return {
    tytul: title,
    streszczenie: extract.length > MAX_EXTRACT ? `${extract.slice(0, MAX_EXTRACT)}…` : extract,
    // Strona ujednoznaczniająca = kilka znaczeń; model powinien dopytać, o które chodzi.
    ujednoznacznienie: type === "disambiguation",
    link: content_urls.desktop.page,
    zrodlo: "Wikipedia (pl.wikipedia.org)",
    pobrano: fetchedAt(),
  };
}

export const wikipedia = tool({
  description:
    "Zwraca krótkie streszczenie hasła z polskiej Wikipedii i link do artykułu. " +
    "Użyj, gdy ktoś pyta „kim był…”, „co to jest…”, prosi o krótką definicję lub tło encyklopedyczne " +
    "(osoby, miejsca, pojęcia, wydarzenia historyczne). Do bieżących wiadomości, cen i aktualności użyj wyszukiwania w internecie. " +
    "W odpowiedzi podaj link do artykułu. Gdy wynik to ujednoznacznienie, dopytaj, o które znaczenie chodzi.",
  inputSchema: z.object({
    haslo: z.string().trim().min(2).max(150).describe("Hasło lub temat po polsku, np. Mikołaj Kopernik, fotosynteza."),
  }),
  execute: async ({ haslo }) => getWikiSummary(haslo),
});
