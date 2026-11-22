import { KNOWLEDGE_MIN_SIMILARITY } from "./knowledge-config.ts";

// Lista źródeł pod odpowiedzią: fragmenty bazy wiedzy, które narzędzie searchKnowledge zwróciło w tej odpowiedzi.
export type KnowledgeSource = { tytul: string; tresc: string; procent: number };

type MessagePart = { type: string; state?: string; output?: unknown };

export const similarityPercent = (similarity: number) => Math.round(similarity * 100);

// Tytuły z linii „📎 Źródło: Cennik Studio Nova, Promocje i zachęty” na końcu odpowiedzi (małe litery, bez ozdobników markdown i cudzysłowów).
const normalize = (text: string) => text.replace(/[*_„”"«»]/g, "").trim().toLowerCase();
export function citedTitles(answer: string): string[] {
  return [...answer.matchAll(/Źródł[oa]:\s*(.+)/gi)].flatMap((line) => line[1].split(",").map(normalize)).filter(Boolean);
}

// Pod odpowiedzią pokazujemy tylko źródła, które agent zacytował. Odmowa („Nie mam tej informacji…”) nie ma linii źródła,
// więc nie ma też listy — słabo pasujący fragment znaleziony przy okazji nie udaje źródła odpowiedzi.
export function filterCitedSources(sources: KnowledgeSource[], answer: string): KnowledgeSource[] {
  const cited = citedTitles(answer);
  if (cited.length === 0) return [];
  return sources.filter((source) => cited.some((title) => title === normalize(source.tytul) || title.includes(normalize(source.tytul))));
}

// Z części wiadomości (wyniki narzędzia) → źródła posortowane od najlepiej pasującego. Ten sam fragment z dwóch wyszukiwań liczymy raz.
// Fragmenty poniżej progu nie liczą się jako źródło (narzędzie ich i tak nie zwraca — tu to samo na wypadek starszych wyników).
export function collectKnowledgeSources(parts: readonly MessagePart[]): KnowledgeSource[] {
  const found = new Map<string, KnowledgeSource>();
  for (const part of parts) {
    if (part.type !== "tool-searchKnowledge" || part.state !== "output-available") continue;
    const wyniki = (part.output as { wyniki?: unknown } | null | undefined)?.wyniki;
    if (!Array.isArray(wyniki)) continue;
    for (const item of wyniki) {
      const { tytul, tresc, podobienstwo } = (item ?? {}) as { tytul?: unknown; tresc?: unknown; podobienstwo?: unknown };
      if (typeof tytul !== "string" || typeof tresc !== "string" || typeof podobienstwo !== "number") continue;
      if (podobienstwo < KNOWLEDGE_MIN_SIMILARITY) continue;
      const key = `${tytul}\n${tresc}`;
      const procent = similarityPercent(podobienstwo);
      if (!found.has(key) || found.get(key)!.procent < procent) found.set(key, { tytul, tresc, procent });
    }
  }
  return [...found.values()].sort((a, b) => b.procent - a.procent);
}
