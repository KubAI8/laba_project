// Potok importu na stronie bazy wiedzy (NEXUS 2100): trzy węzły (podział → embeddingi → zapis) zapalają się po kolei, gdy serwer
// przysyła kolejne etapy. To wizualizacja PRAWDZIWEGO postępu (te same etapy co komunikaty „Dzielę tekst…” i błędy z podpowiedzią).
// Czyste funkcje — rysuje je app/import-pipeline.tsx.
import { IMPORT_STAGES, type ImportStage } from "./knowledge.ts";

export const PIPELINE_STAGES: readonly ImportStage[] = IMPORT_STAGES;

export const PIPELINE_LABELS: Record<ImportStage, string> = { split: "Podział", embed: "Embeddingi", save: "Zapis" };

export type NodeState = "pending" | "active" | "done" | "failed";

// Znak w węźle (w kolorze tekstu; stan niesie też obrys, więc nie opiera się tylko na kolorze).
export const NODE_GLYPHS: Record<NodeState, string> = { pending: "○", active: "◉", done: "✓", failed: "△" };

// Opis stanu dla czytników ekranu (lista etapów nie jest strefą „live” — ogłasza ją istniejący komunikat o postępie).
export const NODE_STATE_TEXT: Record<NodeState, string> = { pending: "oczekuje", active: "trwa", done: "gotowe", failed: "błąd" };

// Stan każdego węzła:
//  - import zakończony sukcesem: wszystkie gotowe;
//  - błąd na etapie X: wcześniejsze gotowe, X z błędem, późniejsze czekają;
//  - import trwa na etapie X: wcześniejsze gotowe, X trwa, późniejsze czekają;
//  - poza importem: wszystkie czekają (potok jako schemat).
export function pipelineStates({ stage, failedAt, finished }: { stage: ImportStage | null; failedAt?: ImportStage; finished: boolean }): NodeState[] {
  if (finished) return PIPELINE_STAGES.map(() => "done");
  const current = failedAt ?? stage;
  if (!current) return PIPELINE_STAGES.map(() => "pending");
  const at = PIPELINE_STAGES.indexOf(current);
  return PIPELINE_STAGES.map((_, index) => (index < at ? "done" : index === at ? (failedAt ? "failed" : "active") : "pending"));
}
