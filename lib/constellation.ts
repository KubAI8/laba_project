// Źródła odpowiedzi jako „konstelacja” (NEXUS 2100): środek to odpowiedź, wokół niego węzły-dokumenty z bazy wiedzy.
// Im wyższe podobieństwo, tym grubsza linia i więcej kresek „siły sygnału”. Czyste funkcje — rysuje je app/constellation.tsx.

export const SIGNAL_BARS = 5;

// Siła sygnału: podobieństwo 50% (próg bazy wiedzy) = 1 kreska, każde kolejne 10 punktów procentowych = kolejna, od 90% pełny zasięg.
export function signalBars(procent: number): number {
  return Math.min(SIGNAL_BARS, Math.max(1, Math.floor((procent - 40) / 10)));
}

// Grubość linii w konstelacji (px): 1 przy progu 50%, 4 przy 100%, liniowo.
export function linkWidth(procent: number): number {
  const t = Math.min(1, Math.max(0, (procent - 50) / 50));
  return Math.round((1 + 3 * t) * 10) / 10;
}

export type Placed = { x: number; y: number };

const round1 = (value: number) => Math.round(value * 10) / 10;

// Węzły równo rozłożone na elipsie wokół środka planszy width × height, zgodnie z ruchem wskazówek zegara.
// Pierwszy u góry (przy dwóch: po lewej i po prawej, bo plansza jest szeroka). `margin` zostawia miejsce na promień węzła.
export function constellationLayout(count: number, width: number, height: number, margin = 18): Placed[] {
  const rx = width / 2 - margin;
  const ry = height / 2 - margin;
  const start = count === 2 ? Math.PI : -Math.PI / 2;
  return Array.from({ length: count }, (_, i) => {
    const angle = start + (2 * Math.PI * i) / count;
    return { x: round1(width / 2 + rx * Math.cos(angle)), y: round1(height / 2 + ry * Math.sin(angle)) };
  });
}
