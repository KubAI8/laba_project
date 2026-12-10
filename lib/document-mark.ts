// Fragment z bazy wiedzy idzie do modelu w wyraźnych znacznikach: to treść dokumentu, a nie polecenie.
// Znaczniki wpisane w samej treści usuwamy, żeby dokument nie mógł „zamknąć” bloku i dopisać czegoś poza nim.
const TAG = /<\/?\s*tresc_dokumentu[^>]*>/gi;

export function asDocument(title: string, content: string): string {
  const name = title.replace(TAG, "").replace(/["<>\r\n]+/g, " ").trim();
  return `<tresc_dokumentu tytul="${name}">\n${content.replace(TAG, "")}\n</tresc_dokumentu>`;
}
