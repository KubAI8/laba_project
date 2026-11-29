// Szczegóły kroków agenta (NEXUS 2100): co dokładnie zrobiło narzędzie — np. o co zapytano bazę wiedzy. Dane pochodzą z wejścia
// narzędzia w częściach wiadomości, a lista kroków w prawej kolumnie pokazuje je pod nazwą kroku. Czyste funkcje.
import { getToolName, isToolUIPart, type UIMessage } from "ai";
import { isRunningState } from "./agent-phase.ts";

const MAX_DETAIL = 60;

const clip = (text: string): string => {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > MAX_DETAIL ? `${flat.slice(0, MAX_DETAIL - 1).trimEnd()}…` : flat;
};

// Wejście bywa niepełne (model dopiero je układa) albo puste — czytamy ostrożnie.
const field = (input: unknown, key: string): unknown => (input && typeof input === "object" ? (input as Record<string, unknown>)[key] : undefined);
const text = (input: unknown, key: string): string | null => {
  const value = field(input, key);
  return typeof value === "string" && value.trim() !== "" ? clip(value) : null;
};

// Szczegóły tylko dla narzędzi, w których jedno pole dobrze mówi, o co chodzi; reszta pokazuje samą nazwę.
const DETAILS: Record<string, (input: unknown) => string | null> = {
  searchKnowledge: (input) => text(input, "pytanie") && `„${text(input, "pytanie")}”`,
  zacheta: (input) => text(input, "temat") && `„${text(input, "temat")}”`,
  generujObraz: (input) => text(input, "temat") && `„${text(input, "temat")}”`,
  wikipedia: (input) => text(input, "haslo"),
  pogoda: (input) => text(input, "miasto"),
  policzCene: (input) => {
    const quantity = field(input, "ilosc");
    return typeof quantity === "number" ? `${quantity} szt.` : null;
  },
};

export function toolDetail(tool: string, input: unknown): string | null {
  return DETAILS[tool]?.(input) ?? null;
}

// Jeden krok agenta: szczegóły jego narzędzi (po jednym na narzędzie, w kolejności wywołań) i czy któreś jest jeszcze w toku.
export type StepInfo = { details: string[]; running: boolean };

// Kroki liczone TAK SAMO jak w toolSteps (lib/tool-labels.ts): granica to „step-start”, a kroki bez narzędzi pomijamy — dzięki temu
// i-ty element tej listy opisuje i-ty krok z toolSteps (pilnuje tego test).
export function stepInfos(parts: UIMessage["parts"]): StepInfo[] {
  const steps: StepInfo[] = [];
  let current: StepInfo | null = null;
  let seen = new Set<string>();
  for (const part of parts) {
    if (part.type === "step-start") {
      if (current) steps.push(current);
      current = null;
      seen = new Set();
    } else if (isToolUIPart(part)) {
      current ??= { details: [], running: false };
      current.running ||= isRunningState(part.state);
      const tool = getToolName(part);
      // Szczegół tylko z pierwszego wywołania danego narzędzia w kroku (przy 6 miastach pogoda pokaże pierwsze, resztę mówi „×6”).
      if (!seen.has(tool)) {
        seen.add(tool);
        const detail = toolDetail(tool, part.input);
        if (detail) current.details.push(detail);
      }
    } else if (part.type === "source-url") {
      // Wyszukiwanie w sieci robi OpenRouter po swojej stronie: widać tylko źródła, a krok i tak istnieje (jak w toolSteps).
      current ??= { details: [], running: false };
    }
  }
  if (current) steps.push(current);
  return steps;
}
