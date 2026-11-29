// Tytuł karty przeglądarki ze stanem agenta (NEXUS 2100): „◉ 00:07 · KROK 2 · Studio Nova · Agent”. Widać go w innych kartach i na pasku
// zadań, więc wiadomo, że odpowiedź jest gotowa, bez wracania do karty. Czysta funkcja — DOM obsługuje app/tab-title.ts.
export const TAB_SEPARATOR = " · ";

// Tytuł bazowy z dopiskiem stanu z przodu; brak tekstu = sam tytuł bazowy.
export function withStatus(base: string, text: string | null): string {
  return text ? `${text}${TAB_SEPARATOR}${base}` : base;
}
