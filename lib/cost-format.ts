// Koszt zapytań OpenRouter. OpenRouter podaje koszt w USD (kredyty) i w dolarach go pokazujemy.
// Osobny plik bez importów serwerowych — używa go przeglądarka.
// usdPln (kurs NBP) jedzie z odpowiedzią tylko do podpowiedzi przy koszcie — do wyświetlania nie jest potrzebny.
export type Cost = { costUsd: number; tokens: number; usdPln?: number };

// „0.40¢” dla kwot poniżej dolara, „$1.23” od dolara w górę.
export function formatCost(costUsd: number): string {
  if (costUsd >= 1) return `$${costUsd.toFixed(2)}`;
  const cents = costUsd * 100;
  return `${cents.toFixed(cents < 0.1 ? 3 : 2)}¢`;
}

export function formatTokens(tokens: number): string {
  return `⬡ ${tokens.toLocaleString("pl-PL")}`;
}

// Wskaźnik energii (NEXUS 2100): dzisiejszy koszt jako pasek „rdzenia” obok licznika w nagłówku. To wyłącznie wizualizacja —
// punkt odniesienia dla pełnego paska, a NIE limit: nic się nie blokuje, a po przekroczeniu pasek zostaje pełny.
export const ENERGY_REFERENCE_USD = 5;

// Wypełnienie paska w pełnych procentach (0–100).
export function energyPercent(costUsd: number, referenceUsd: number = ENERGY_REFERENCE_USD): number {
  if (!Number.isFinite(costUsd) || costUsd <= 0 || referenceUsd <= 0) return 0;
  return Math.min(100, Math.round((costUsd / referenceUsd) * 100));
}
