// Podpis linku do źródła z internetu: tytuł, a gdy go brak — nazwa serwisu z adresu. Adres od dostawcy wyszukiwania bywa niepełny
// (bez „https://”), a new URL() na takim tekście rzuca wyjątek i wywala cały czat, więc tu zawsze wraca jakiś napis.
export function sourceLabel(source: { title?: string | null; url: string }): string {
  if (source.title) return source.title;
  try {
    return new URL(source.url).hostname || source.url;
  } catch {
    return source.url;
  }
}
