// Rolka /rolka: 15-sekundowa animacja z treści strony powitalnej (lib/landing.ts). Tu są tylko czasy scen i adres aplikacji —
// CSS dostaje czasy jako zmienne (--start, --end), więc długość rolki zmienia się w jednym miejscu. Bez bazy i bez modelu.

export const REEL_SECONDS = 15;

// Sceny: [od, do] w sekundach. Ostatnia trwa do końca i zostaje na ekranie (bez wyjścia).
export const REEL_SCENES = {
  problem: { start: 0, end: 3 },
  features: { start: 3, end: 10 },
  final: { start: 10, end: REEL_SECONDS },
} as const;

// Trzy funkcje to trzy slajdy jeden po drugim, każdy tyle samo (7 s / 3). Wyjście sceny jest krótkie (0,2 s), żeby następna wchodziła od razu.
export const SCENE_OUT = 0.2;
export function slideTimes(count: number): { start: number; end: number }[] {
  const { start, end } = REEL_SCENES.features;
  const length = (end - start) / count;
  return Array.from({ length: count }, (_, index) => ({ start: start + index * length, end: start + (index + 1) * length }));
}

// Sigile funkcji — te same znaki co w aplikacji: ▤ baza wiedzy (krok narzędzia), Σ policzCene, ☰ Triage (menu).
export const FEATURE_SIGILS: Record<string, string> = { szkic: "▤", wycena: "Σ", triage: "☰" };

// Adres do pokazania na ostatniej planszy: sam host (bez https:// i ukośnika). Brak albo pusta wartość = null (pokazujemy samą nazwę).
export function siteLabel(value: string | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
    return `${url.host}${url.pathname === "/" ? "" : url.pathname.replace(/\/$/, "")}`;
  } catch {
    return null;
  }
}

export const seconds = (value: number) => `${Math.round(value * 1000) / 1000}s`;
