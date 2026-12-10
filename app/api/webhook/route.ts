import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { requireBearerSecret } from "../../../lib/auth/automation";
import { polishTime } from "../../../lib/briefing";
import { createCostMeter } from "../../../lib/cost";
import { describeModelError } from "../../../lib/images";
import { getBriefingModelId } from "../../../lib/model";
import { getSupabase } from "../../../lib/supabase";
import { reactToEvent, readEvent } from "../../../lib/webhook";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Zdarzenie z innego systemu: POST z nagłówkiem „Authorization: Bearer <WEBHOOK_SECRET>”.
export async function POST(req: Request) {
  // Najpierw sekret — bez niego nie czytamy treści, nie dotykamy bazy ani modelu.
  const denied = requireBearerSecret(req, "WEBHOOK_SECRET");
  if (denied) return denied;

  const read = readEvent(await req.text());
  if (read.ok === false) return Response.json({ ok: false, message: read.message }, { status: 400 });

  const now = new Date();
  // Ta sama linijka co przy harmonogramie: do odpowiedzi i do logów Vercel.
  const report = (status: string) => {
    const podsumowanie = { wyzwalacz: "webhook", status, godzina: polishTime(now) };
    console.log(`Briefing: wyzwalacz=webhook, status=${status}, godzina=${podsumowanie.godzina}`);
    return podsumowanie;
  };
  const failed = (message: string, status: number) => Response.json({ ok: false, message, podsumowanie: report("błąd") }, { status });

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
    return failed(`Brak konfiguracji, uzupełnij zmienne: ${missing.join(", ")}.`, 500);
  }

  const meter = createCostMeter();
  try {
    const result = await reactToEvent({
      event: read.event,
      model: createOpenRouter({ apiKey, fetch: meter.fetch })(modelId, { usage: { include: true } }),
      db,
      now,
      describeError: (error) => describeModelError(error, "chat"),
    });
    if (result.ok === false) return failed(result.message, result.status);
    // Powtórka to nie błąd (200) — inaczej nadawca ponawiałby ją bez końca.
    const message = result.duplicate ? `To powtórka: zdarzenie ${read.event.event_id} już było, nie tworzę drugiego wpisu.` : undefined;
    const podsumowanie = report(result.duplicate ? "powtórka" : result.briefing.status);
    return Response.json({ ok: true, message, podsumowanie, briefing: result.briefing, cost: await meter.cost() });
  } catch (error) {
    console.error("Błąd webhooka:", error);
    return failed("Nie udało się obsłużyć zdarzenia z powodu błędu serwera.", 500);
  }
}
