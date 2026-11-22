// Efekt „dekodowania” (NEXUS 2100): gdy odpowiedź się pisze, ostatnie znaki to migoczące glify, które przesuwają się
// razem z tekstem — za nimi zostaje odszyfrowany tekst. Odstępy i nowe linie zostają, żeby układ nie skakał.

// Dłuższe czoło = znaki dłużej zostają glifami, zanim się „odszyfrują”; wolniejsze odświeżanie = spokojniejsze migotanie.
export const DECODE_LENGTH = 26;
export const DECODE_GLYPHS = "▓▒░<>/\\|=+#%01ΣΞΦΨΛ";
export const DECODE_INTERVAL_MS = 150;

export function splitDecodeTail(text: string, length = DECODE_LENGTH): { stable: string; tail: string } {
  const cut = Math.max(0, text.length - length);
  return { stable: text.slice(0, cut), tail: text.slice(cut) };
}

export function scramble(tail: string, random: () => number = Math.random): string {
  return [...tail].map((char) => (/\s/.test(char) ? char : DECODE_GLYPHS[Math.floor(random() * DECODE_GLYPHS.length)])).join("");
}
