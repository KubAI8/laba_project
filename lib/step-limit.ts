import { readOpenRouterCost } from "./cost.ts";
import type { StopReason } from "./agent-limits.ts";

// Metadane odpowiedzi czatu: czas pobrania, ID modelu z API, kroki, czas zadania, powód zatrzymania oraz koszt i tokeny.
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
  {
    now = Date.now,
    usdPln,
    stopReason = () => undefined,
    extra = () => ({ costUsd: 0, tokens: 0 }),
  }: { now?: () => number; usdPln?: number; stopReason?: () => StopReason | undefined; extra?: () => { costUsd: number; tokens: number } } = {},
) {
  const startedAt = now();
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
    // Limit = agent nie skończył sam: zużył kroki, wywołania narzędzi albo czas.
    if (part.type === "finish") {
      return {
        steps: finishedSteps,
        durationMs: now() - startedAt,
        stopReason: stopReason() ?? (finishedSteps >= maxSteps ? "steps" : undefined),
        cost: { costUsd: costUsd + extra().costUsd, tokens: tokens + extra().tokens, usdPln },
      };
    }
    return undefined;
  };
}
