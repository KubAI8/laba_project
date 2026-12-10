import { usageTracker } from "../../../lib/usage";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { requireSession } from "../../../lib/auth/user";
import { checkRateLimit } from "../../../lib/auth/rate-limit";
import { readTriageRequest } from "../../../lib/email-split";
import { triageEmails } from "../../../lib/email-triage";
import { lookupKnowledge } from "../../../lib/knowledge-tool";
import { getQueryEmbedder } from "../../../lib/model";
import { getSupabase } from "../../../lib/supabase";
import { createCostMeter } from "../../../lib/cost";

// Najdłużej trwa jedno wywołanie modelu (maile idą równolegle) plus zapas.
export const maxDuration = 60;

export async function POST(req: Request) {
  // Najpierw sesja — bez niej nie czytamy treści i nie dotykamy OpenRouter.
  const denied = await requireSession();
  if (denied) return denied;
  const usage = usageTracker();
  const limited = await checkRateLimit("/api/email-triage", process.env.OPENROUTER_MODEL, usage);
  if (limited) return limited;

  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;
  if (!apiKey || !model) {
    return Response.json(
      { ok: false, message: "Brak konfiguracji: uzupełnij OPENROUTER_API_KEY i OPENROUTER_MODEL w pliku .env.local." },
      { status: 500 },
    );
  }

  const request = readTriageRequest(await req.json().catch(() => null));
  if (request.ok === false) return Response.json(request, { status: 400 });

  // require_parameters: tylko dostawcy obsługujący structured output.
  const meter = createCostMeter();
  const openrouter = createOpenRouter({ apiKey, fetch: meter.fetch });
  // Przed każdym szkicem serwer przeszukuje bazę wiedzy tą samą funkcją, z której korzysta narzędzie searchKnowledge.
  const db = getSupabase();
  const embedQuery = getQueryEmbedder(meter.fetch, usage);
  const results = await triageEmails(usage.language(openrouter(model, { usage: { include: true }, provider: { require_parameters: true } })), request.emails, (query) =>
    lookupKnowledge(db, embedQuery, query),
  );
  return Response.json({ ok: true, results, cost: await meter.cost() });
}
