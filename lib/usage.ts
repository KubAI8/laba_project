// Zużycie tokenów: nakładka na model, która po każdym wywołaniu dopisuje liczby z AI SDK do wiersza w api_usage.
// Jeden tracker = jedno żądanie użytkownika = jeden wiersz. Kroki rozmowy, embeddingi i tytuł rozmowy sumują się w nim,
// więc wynik jest taki sam jak `result.usage` (suma wszystkich kroków) plus pozostałe wywołania tego żądania.
// Liczb nie szacujemy: gdy dostawca nic nie poda (np. po „Stop”), nic nie dodajemy.
import { wrapEmbeddingModel, wrapImageModel, wrapLanguageModel } from "ai";
import type { SupabaseClient } from "@supabase/supabase-js";

type Language = Parameters<typeof wrapLanguageModel>[0]["model"];
type Embedding = Parameters<typeof wrapEmbeddingModel>[0]["model"];
type Image = Parameters<typeof wrapImageModel>[0]["model"];

export type UsageTracker = ReturnType<typeof usageTracker>;

export function usageTracker() {
  let row: { db: SupabaseClient; id: number } | null = null;
  let input = 0;
  let output = 0;
  let mainModel: string | undefined;
  // Zapisy idą po kolei, żeby wolniejszy nie nadpisał nowszej sumy.
  let saved: Promise<void> = Promise.resolve();

  function add(modelId: string, inputTokens = 0, outputTokens = 0, embedding = false): Promise<void> {
    if (!row) return saved;
    input += inputTokens;
    output += outputTokens;
    // W kolumnie model zostaje model, który pisał albo rysował; embedding tylko wtedy, gdy nie było nic innego.
    if (!embedding) mainModel = modelId;
    const values = { model: mainModel ?? modelId, input_tokens: input, output_tokens: output };
    const { db, id } = row;
    saved = saved.then(async () => {
      try {
        const { error } = await db.from("api_usage").update(values).eq("id", id);
        if (error) throw error;
      } catch (error) {
        console.warn("Nie udało się zapisać zużycia tokenów:", error);
      }
    });
    return saved;
  }

  return {
    // Wołane, gdy limit wpuścił żądanie i powstał jego wiersz.
    bind(db: SupabaseClient, id: number) {
      row = { db, id };
      input = output = 0;
      mainModel = undefined;
    },
    language: (model: unknown) =>
      wrapLanguageModel({
        model: model as Language,
        middleware: {
          specificationVersion: "v4",
          wrapGenerate: async ({ doGenerate, model }) => {
            const result = await doGenerate();
            await add(model.modelId, result.usage.inputTokens.total, result.usage.outputTokens.total);
            return result;
          },
          wrapStream: async ({ doStream, model }) => {
            const { stream, ...rest } = await doStream();
            type Part = typeof stream extends ReadableStream<infer P> ? P : never;
            return {
              ...rest,
              stream: stream.pipeThrough(
                new TransformStream<Part, Part>({
                  async transform(part, controller) {
                    if (part.type === "finish") await add(model.modelId, part.usage.inputTokens.total, part.usage.outputTokens.total);
                    controller.enqueue(part);
                  },
                }),
              ),
            };
          },
        },
      }),
    embedding: (model: unknown) =>
      wrapEmbeddingModel({
        model: model as Embedding,
        middleware: {
          specificationVersion: "v4",
          wrapEmbed: async ({ doEmbed, model }) => {
            const result = await doEmbed();
            await add(model.modelId, result.usage?.tokens, 0, true);
            return result;
          },
        },
      }),
    image: (model: unknown) =>
      wrapImageModel({
        model: model as Image,
        middleware: {
          specificationVersion: "v4",
          wrapGenerate: async ({ doGenerate, model }) => {
            const result = await doGenerate();
            await add(model.modelId, result.usage?.inputTokens, result.usage?.outputTokens);
            return result;
          },
        },
      }),
  };
}
