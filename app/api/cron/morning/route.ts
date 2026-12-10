import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { requireBearerSecret } from "../../../../lib/auth/automation";
import { createBriefing, cronTrigger } from "../../../../lib/briefing";
import { createCostMeter } from "../../../../lib/cost";
import { describeModelError } from "../../../../lib/images";
import { getBriefingModelId } from "../../../../lib/model";
import { getSupabase } from "../../../../lib/supabase";

// Każde wywołanie ma się wykonać naprawdę — nigdy odpowiedź z pamięci podręcznej.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Poranny briefing z harmonogramu (vercel.json) albo wywołany ręcznie: GET z nagłówkiem „Authorization: Bearer <CRON_SECRET>”.
export async function GET(req: Request) {
  // Najpierw sekret — bez niego nie pobieramy danych, nie dotykamy bazy ani modelu.
  const denied = requireBearerSecret(req, "CRON_SECRET");
  if (denied) return denied;

  // Wszystkie zmienne sprawdzamy przed pracą, żeby nie płacić za model, gdy wyniku nie da się zapisać.
  const apiKey = process.env.OPENROUTER_API_KEY;
  const modelId = getBriefingModelId();
  const db = getSupabase();
  if (!apiKey || !modelId || !db) {
    const missing = [
      !apiKey && "OPENROUTER_API_KEY",
      !modelId && "OPENROUTER_BRIEFING_MODEL (albo OPENROUTER_MODEL)",
      !process.env.SUPABASE_URL && "SUPABASE_URL",
      !process.env.SUPABASE_SECRET_KEY && "SUPABASE_SECRET_KEY",
    ].filter(Boolean);
    return Response.json({ ok: false, message: `Brak konfiguracji, uzupełnij zmienne: ${missing.join(", ")}.` }, { status: 500 });
  }

  const meter = createCostMeter();
  try {
    const result = await createBriefing({
      model: createOpenRouter({ apiKey, fetch: meter.fetch })(modelId, { usage: { include: true } }),
      db,
      trigger: cronTrigger(req.headers),
      describeError: (error) => describeModelError(error, "chat"),
    });
    const cost = await meter.cost();
    if (result.ok === false) return Response.json({ ok: false, message: result.message, cost }, { status: result.status });
    return Response.json({ ok: true, briefing: result.briefing, cost });
  } catch (error) {
    console.error("Błąd briefingu:", error);
    return Response.json({ ok: false, message: "Briefing nie powstał z powodu błędu serwera." }, { status: 500 });
  }
}
