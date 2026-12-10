import { embed } from "ai";
import { createOpenRouter, type OpenRouterProvider } from "@openrouter/ai-sdk-provider";
import type { UsageTracker } from "./usage.ts";

// Model embeddingów bazy wiedzy (RAG). Ten sam model służy do zapisu dokumentów i do pytań —
// wektory z różnych modeli nie nadają się do porównywania.
// Sprawdzone 2026-11-22: model openai/text-embedding-3-small, długość embeddingu 1536 (= vector(1536) w tabeli chunks).
export function getEmbeddingModel(meteredFetch?: typeof fetch, usage?: UsageTracker) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const modelId = process.env.OPENROUTER_EMBEDDING_MODEL;
  if (!apiKey || !modelId) return null;
  const model = createOpenRouter({ apiKey, fetch: meteredFetch }).textEmbeddingModel(modelId);
  return { modelId, model: usage ? usage.embedding(model) : model };
}

// Embedding jednego pytania (tym samym modelem co dokumenty) albo null, gdy model nie jest skonfigurowany.
export function getQueryEmbedder(meteredFetch?: typeof fetch, usage?: UsageTracker): ((text: string) => Promise<number[]>) | null {
  const embedding = getEmbeddingModel(meteredFetch, usage);
  if (!embedding) return null;
  return async (value) => (await embed({ model: embedding.model, value })).embedding;
}

// Model porannego briefingu: osobny z OPENROUTER_BRIEFING_MODEL, a gdy go nie ma — model czatu.
export const getBriefingModelId = () => process.env.OPENROUTER_BRIEFING_MODEL || process.env.OPENROUTER_MODEL || null;

// Wyszukiwanie w internecie (czat i misje): wykonuje je OpenRouter po swojej stronie; "native" = wyszukiwarka dostawcy modelu.
export const webSearchTool = (openrouter: OpenRouterProvider) => openrouter.tools.webSearch({ maxResults: 3, engine: "native" });
