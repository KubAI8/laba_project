import { fetchedAt } from "./current-time.ts";

// Prasówka z darmowego kanału RSS Google News (bez klucza). Temat zmienia się tylko tutaj.
export const NEWS_TOPIC = 'intitle:"sztuczna inteligencja" OR intitle:AI model OR OpenAI OR Anthropic OR Gemini';
export const NEWS_DAYS = 7;
const NEWS_LIMIT = 3;
const TIMEOUT_MS = 5000;

export function newsFeedUrl(topic: string = NEWS_TOPIC) {
  return `https://news.google.com/rss/search?${new URLSearchParams({ q: `${topic} when:${NEWS_DAYS}d`, hl: "pl", gl: "PL", ceid: "PL:pl" })}`;
}

export type NewsItem = { tytul: string; serwis: string; data: string; link: string };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeXml(value: string) {
  const cdata = value.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
  if (cdata) return cdata[1].trim();
  return value
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
      if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? match;
      const point = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return point <= 0x10ffff ? String.fromCodePoint(point) : match;
    })
    .trim();
}

const field = (item: string, tag: string) => decodeXml(item.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`))?.[1] ?? "");

// Najnowsze wiadomości z ostatnich NEWS_DAYS dni. Wpisy bez tytułu, daty albo linku http(s) odpadają.
export function parseNews(xml: string, now: Date = new Date()): NewsItem[] {
  const oldest = now.getTime() - NEWS_DAYS * 24 * 60 * 60 * 1000;
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)]
    .map(([, item]) => {
      const serwis = field(item, "source");
      const title = field(item, "title");
      // Google News dokleja do tytułu „ - Nazwa serwisu”.
      const tytul = serwis && title.endsWith(` - ${serwis}`) ? title.slice(0, -(serwis.length + 3)) : title;
      return { tytul, serwis: serwis || "nieznany serwis", time: Date.parse(field(item, "pubDate")), link: field(item, "link") };
    })
    .filter((n) => n.tytul && /^https?:\/\/\S+$/.test(n.link) && n.time >= oldest)
    .sort((a, b) => b.time - a.time)
    .slice(0, NEWS_LIMIT)
    .map(({ tytul, serwis, time, link }) => ({ tytul, serwis, data: new Date(time).toLocaleDateString("en-CA", { timeZone: "Europe/Warsaw" }), link }));
}

// `fetchFn` jako parametr — w testach podmieniamy sieć. Nigdy nie rzuca: kłopot ze źródłem to pole `blad`.
export async function getNews(fetchFn: typeof fetch = fetch, now: Date = new Date()) {
  const base = { temat: NEWS_TOPIC, pobrano: fetchedAt() };
  try {
    const response = await fetchFn(newsFeedUrl(), { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return { ...base, blad: `Google News zwrócił błąd (${response.status}).` };
    const xml = await response.text();
    if (!xml.includes("<rss")) return { ...base, blad: "Google News zwrócił dane w nieoczekiwanym formacie." };
    const wiadomosci = parseNews(xml, now);
    if (wiadomosci.length === 0) return { ...base, blad: `Brak wiadomości na ten temat z ostatnich ${NEWS_DAYS} dni.` };
    return { ...base, wiadomosci };
  } catch {
    return { ...base, blad: "Google News nie odpowiada." };
  }
}
