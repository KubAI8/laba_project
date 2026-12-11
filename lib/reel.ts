// Rolka /rolka: 15-sekundowa animacja z treści strony powitalnej (lib/landing.ts). Tu są tylko czasy scen i adres aplikacji —
// CSS dostaje czasy jako zmienne (--start, --end), więc długość rolki zmienia się w jednym miejscu. Bez bazy i bez modelu.

export const REEL_SECONDS = 15;

// Sceny: [od, do] w sekundach. Ostatnia trwa do końca i zostaje na ekranie (bez wyjścia).
export const REEL_SCENES = {
  problem: { start: 0, end: 3 },
  features: { start: 3, end: 10 },
  final: { start: 10, end: REEL_SECONDS },
} as const;

// Trzy funkcje wchodzą jedna po drugiej, co 2 s, zaczynając chwilę po początku sceny.
// Wyjście sceny trwa krótko (0,35 s), żeby następna wchodziła od razu; wejścia są szybkie (0,4–0,5 s) i ustawione w reel.css.
export const SCENE_OUT = 0.35;

export const FEATURE_FIRST = 3.3;
export const FEATURE_STEP = 2;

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
