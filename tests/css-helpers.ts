// Wspólne funkcje testów kontrastu: odczyt zmiennych CSS i kontrast wg WCAG 2.1 liczony z prawdziwych wartości w arkuszach.
import assert from "node:assert/strict";

export type Rgba = [number, number, number, number];

// Treść pierwszego bloku `selector { … }` (od pozycji `from`) — bez zagnieżdżeń, jak w arkuszach tego projektu.
export function cssBlock(css: string, selector: string, from = 0): string {
  const start = css.indexOf(`${selector} {`, from);
  assert.ok(start >= 0, `brak bloku ${selector}`);
  return css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
}

// Zmienne CSS z treści bloku: { "--ion": "#2f4bff", … }.
export function vars(body: string): Record<string, string> {
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

export function parseColor(value: string): Rgba {
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)).concat(1) as Rgba;
  const rgba = value.match(/^rgba?\(([^)]+)\)$/);
  assert.ok(rgba, `nieobsługiwany kolor: ${value}`);
  const [r, g, b, a = 1] = rgba[1].split(",").map(Number);
  return [r, g, b, a];
}

// Półprzezroczyste tło nakładamy po kolei na to, co pod spodem (np. dymek → panel → strona).
export function flatten(theme: Record<string, string>, layers: string[]): Rgba {
  return layers
    .map((name) => parseColor(theme[name]))
    .reduce((under, [r, g, b, a]) => [
      r * a + under[0] * (1 - a),
      g * a + under[1] * (1 - a),
      b * a + under[2] * (1 - a),
      1,
    ]);
}

export function luminance([r, g, b]: Rgba): number {
  const [R, G, B] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

// Kontrast koloru tekstu `fg` na tle złożonym z warstw `layers` (od spodu) w danym motywie.
export function contrast(theme: Record<string, string>, fg: string, layers: string[]): number {
  const text = flatten(theme, [...layers, fg]);
  const back = flatten(theme, layers);
  const [hi, lo] = [luminance(text), luminance(back)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}
