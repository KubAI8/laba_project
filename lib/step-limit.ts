import { readOpenRouterCost } from "./cost.ts";

// Metadane odpowiedzi czatu: czas pobrania, ID modelu z API, limit kroków oraz koszt i tokeny.
// Liczniki żyją w domknięciu — jedna funkcja na jedno zapytanie.
type StreamPart = {
  type: string;
  response?: { modelId: string };
  usage?: { totalTokens?: number };
  providerMetadata?: unknown;
  toolName?: string;
  output?: unknown;
};

export function createChatMetadata(
  maxSteps: number,
  { now = Date.now, usdPln }: { now?: () => number; usdPln?: number } = {},
) {
  let finishedSteps = 0;
  let costUsd = 0;
  let tokens = 0;
  return ({ part }: { part: StreamPart }) => {
    if (part.type === "start") return { fetchedAt: now() };
    if (part.type === "finish-step") {
      finishedSteps++;
      costUsd += readOpenRouterCost(part.providerMetadata);
      tokens += part.usage?.totalTokens ?? 0;
      return { modelId: part.response?.modelId };
    }
    // Obraz z narzędzia to osobne zapytanie do OpenRouter — jego koszt też wchodzi do odpowiedzi.
    if (part.type === "tool-result" && part.toolName === "generujObraz") {
      const output = part.output as { costUsd?: number; tokens?: number } | undefined;
      costUsd += output?.costUsd ?? 0;
      tokens += output?.tokens ?? 0;
      return undefined;
    }
    // Wszystkie kroki zużyte = agent nie skończył sam, tylko zatrzymał go limit.
    if (part.type === "finish") {
      return { steps: finishedSteps, stepLimitReached: finishedSteps >= maxSteps, cost: { costUsd, tokens, usdPln } };
    }
    return undefined;
  };
}
