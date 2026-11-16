// Koszt zapytań OpenRouter. OpenRouter podaje koszt w USD (kredyty) — przeliczamy na PLN kursem NBP.
// Osobny plik bez importów serwerowych — używa go przeglądarka.
export type Cost = { costUsd: number; tokens: number; usdPln?: number };

// „0,42 gr” dla drobnych kwot, „1,23 zł” od złotówki w górę; bez kursu pokazujemy dolary.
export function formatCost(costUsd: number, usdPln?: number): string {
  if (usdPln === undefined) return `$${costUsd.toFixed(costUsd < 0.01 ? 5 : 3)}`;
  const pln = costUsd * usdPln;
  const fmt = (value: number, digits: number) =>
    value.toLocaleString("pl-PL", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return pln < 1 ? `${fmt(pln * 100, pln * 100 < 0.1 ? 3 : 2)} gr` : `${fmt(pln, 2)} zł`;
}

export function formatTokens(tokens: number): string {
  return `${tokens.toLocaleString("pl-PL")} ${tokens === 1 ? "token" : "tokenów"}`;
}
