import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { requireBearerSecret } from "../../../../lib/auth/automation";
import { createBriefing, cronTrigger, runReport } from "../../../../lib/briefing";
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

  const now = new Date();
  const trigger = cronTrigger(req.headers);
  // Logi Vercel pokazują to, co trafi na konsolę, a nie treść odpowiedzi — dlatego jedna linijka w obu miejscach.
  const report = (result: Parameters<typeof runReport>[1]) => {
    const podsumowanie = runReport(trigger, result, now);
    console.log(`Briefing: wyzwalacz=${podsumowanie.wyzwalacz}, status=${podsumowanie.status}, godzina=${podsumowanie.godzina}`);
    return podsumowanie;
  };
  const crash = (message: string) =>
    Response.json({ ok: false, message, podsumowanie: report({ ok: false, status: 500, message }) }, { status: 500 });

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
    return crash(`Brak konfiguracji, uzupełnij zmienne: ${missing.join(", ")}.`);
  }

  const meter = createCostMeter();
  try {
    const result = await createBriefing({
      model: createOpenRouter({ apiKey, fetch: meter.fetch })(modelId, { usage: { include: true } }),
      db,
      trigger,
      now,
      describeError: (error) => describeModelError(error, "chat"),
    });
    const podsumowanie = report(result);
    const cost = await meter.cost();
    if (result.ok === false) return Response.json({ ok: false, message: result.message, podsumowanie, cost }, { status: result.status });
    // Duplikat to nie błąd (200) — inaczej Vercel oznaczyłby uruchomienie jako nieudane.
    const message = result.duplicate ? "Briefing z harmonogramu na dziś już jest — nie tworzę drugiego." : undefined;
    return Response.json({ ok: true, message, podsumowanie, briefing: result.briefing, cost });
  } catch (error) {
    console.error("Błąd briefingu:", error);
    return crash("Briefing nie powstał z powodu błędu serwera.");
  }
}
