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
