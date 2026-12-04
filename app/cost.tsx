"use client";

import { useEffect, useState } from "react";
import { ENERGY_REFERENCE_USD, energyPercent, formatCost, formatTokens, type Cost } from "../lib/cost-format";

// Koszty w przeglądarce — wspólne dla czatu i wszystkich stron z płatnymi zapytaniami: linia pod wynikiem i suma za dziś.
// Suma to wygoda jednej przeglądarki, więc localStorage (z try/catch: tryb prywatny itp.).
const COST_KEY = "agent-koszt-dzis";
export const COST_EVENT = "agent:cost";
export type DailyCost = { date: string; costUsd: number; usdPln?: number };
const todayKey = () => new Date().toLocaleDateString("sv-SE"); // RRRR-MM-DD w lokalnej strefie

export function readDailyCost(): DailyCost {
  try {
    const saved = JSON.parse(localStorage.getItem(COST_KEY) ?? "null") as DailyCost | null;
    if (saved?.date === todayKey()) return saved;
  } catch {}
  return { date: todayKey(), costUsd: 0 };
}

// „Koszt dziś” w nagłówku — ten sam na każdej stronie.
export function DailyCostCounter() {
  const [dailyCost, setDailyCost] = useState<DailyCost>(() => ({ date: todayKey(), costUsd: 0 }));
  useEffect(() => {
    setDailyCost(readDailyCost()); // dopiero w przeglądarce — serwer nie zna localStorage
    const onCost = (event: Event) => setDailyCost((event as CustomEvent<DailyCost>).detail);
    window.addEventListener(COST_EVENT, onCost);
    return () => window.removeEventListener(COST_EVENT, onCost);
  }, []);
  return (
    <div className="subtle" title={`Suma kosztów OpenRouter z tej przeglądarki za ${dailyCost.date}: $${dailyCost.costUsd.toFixed(6)}`}>
      Koszt dziś: ≈ {formatCost(dailyCost.costUsd)}
      {/* Wskaźnik energii: wizualizacja kosztu dnia względem ${ENERGY_REFERENCE_USD}, bez żadnego limitu. */}
      <span
        className="energy"
        role="img"
        aria-label={`Wskaźnik energii: ${energyPercent(dailyCost.costUsd)}% skali ${ENERGY_REFERENCE_USD} dolarów dziennie`}
      >
        <i style={{ width: `${energyPercent(dailyCost.costUsd)}%` }} />
      </span>
    </div>
  );
}

// Dolicza koszt do sumy za dziś i daje znać licznikowi w nagłówku (zakładki Analiza i Podróż są na tej samej stronie co czat).
export function addDailyCost(cost: Cost | undefined) {
  if (!cost || cost.costUsd <= 0) return;
  const current = readDailyCost(); // świeży odczyt: nowy dzień albo druga karta
  const next = { date: current.date, costUsd: current.costUsd + cost.costUsd, usdPln: cost.usdPln ?? current.usdPln };
  try {
    localStorage.setItem(COST_KEY, JSON.stringify(next));
  } catch {}
  window.dispatchEvent(new CustomEvent<DailyCost>(COST_EVENT, { detail: next }));
}

export function CostLine({ cost }: { cost: Cost }) {
  return (
    <div
      className="msg-meta"
      title={`Koszt OpenRouter: $${cost.costUsd.toFixed(6)}${cost.usdPln ? ` · kurs NBP USD ${cost.usdPln}` : ""}`}
    >
      ≈ {formatCost(cost.costUsd)} · {formatTokens(cost.tokens)}
    </div>
  );
}
