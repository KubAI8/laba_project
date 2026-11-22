import { embed } from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";

// Model embeddingów bazy wiedzy (RAG). Ten sam model służy do zapisu dokumentów i do pytań —
// wektory z różnych modeli nie nadają się do porównywania.
// Sprawdzone 2026-11-22: model openai/text-embedding-3-small, długość embeddingu 1536 (= vector(1536) w tabeli chunks).
export function getEmbeddingModel() {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const modelId = process.env.OPENROUTER_EMBEDDING_MODEL;
  if (!apiKey || !modelId) return null;
  return { modelId, model: createOpenRouter({ apiKey }).textEmbeddingModel(modelId) };
}

// Embedding jednego pytania (tym samym modelem co dokumenty) albo null, gdy model nie jest skonfigurowany.
export function getQueryEmbedder(): ((text: string) => Promise<number[]>) | null {
  const embedding = getEmbeddingModel();
  if (!embedding) return null;
  return async (value) => (await embed({ model: embedding.model, value })).embedding;
}
