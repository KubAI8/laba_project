import { usageTracker } from "../../../../lib/usage";
import { embed } from "ai";
import { requireSession } from "../../../../lib/auth/user";
import { checkRateLimit } from "../../../../lib/auth/rate-limit";
import { getSupabase } from "../../../../lib/supabase";
import { getEmbeddingModel } from "../../../../lib/model";
import { createCostMeter } from "../../../../lib/cost";
import { MAX_QUERY_LENGTH, searchKnowledge } from "../../../../lib/knowledge";

// Wyszukiwanie w bazie wiedzy: GET /api/knowledge/search?q=pytanie[&n=3]
export async function GET(req: Request) {
  // Najpierw sesja — bez niej nie dotykamy bazy ani modelu.
  const denied = await requireSession();
  if (denied) return denied;
  const usage = usageTracker();
  const limited = await checkRateLimit("/api/knowledge/search", process.env.OPENROUTER_EMBEDDING_MODEL, usage);
  if (limited) return limited;

  const url = new URL(req.url);
  const query = url.searchParams.get("q")?.trim() ?? "";
  if (!query || query.length > MAX_QUERY_LENGTH) {
    return Response.json({ ok: false, message: `Podaj pytanie w parametrze q (1–${MAX_QUERY_LENGTH} znaków).` }, { status: 400 });
  }

  const db = getSupabase();
  const meter = createCostMeter();
  const embedding = getEmbeddingModel(meter.fetch, usage);
  if (!db || !embedding) {
    return Response.json({ ok: false, message: "Brak konfiguracji bazy lub modelu embeddingów." }, { status: 500 });
  }

  try {
    const { embedding: vector } = await embed({ model: embedding.model, value: query });
    const result = await searchKnowledge(db, vector, Number(url.searchParams.get("n")) || undefined);
    if (result.ok === false) return Response.json({ ok: false, message: result.message }, { status: 502 });
    return Response.json({ ok: true, query, matches: result.matches, cost: await meter.cost() });
  } catch (error) {
    return Response.json({ ok: false, message: error instanceof Error ? error.message : "Błąd embeddingu." }, { status: 502 });
  }
}
