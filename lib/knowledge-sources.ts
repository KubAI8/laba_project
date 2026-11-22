import { KNOWLEDGE_MIN_SIMILARITY } from "./knowledge-config.ts";

// Lista źródeł pod odpowiedzią: fragmenty bazy wiedzy, które narzędzie searchKnowledge zwróciło w tej odpowiedzi.
export type KnowledgeSource = { tytul: string; tresc: string; procent: number };

type MessagePart = { type: string; state?: string; output?: unknown };

export const similarityPercent = (similarity: number) => Math.round(similarity * 100);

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
