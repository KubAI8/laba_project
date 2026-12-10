import { usageTracker } from "../../../../lib/usage";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { requireSession } from "../../../../lib/auth/user";
import { checkRateLimit } from "../../../../lib/auth/rate-limit";
import { summarizeTrip, summaryRequestSchema } from "../../../../lib/travel-summary";
import { describeModelError } from "../../../../lib/images";
import { createCostMeter } from "../../../../lib/cost";

// Podsumowanie od agenta pod kartami podróży: 2–3 zdania, co spakować i na co uważać.
export async function POST(req: Request) {
  // Najpierw sesja — bez niej nie wywołujemy modelu.
  const denied = await requireSession();
  if (denied) return denied;
  const usage = usageTracker();
  const limited = await checkRateLimit("/api/travel/summary", process.env.OPENROUTER_MODEL, usage);
  if (limited) return limited;

  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;
  if (!apiKey || !model) {
    return Response.json(
      { ok: false, message: "Brak konfiguracji: uzupełnij OPENROUTER_API_KEY i OPENROUTER_MODEL w pliku .env.local." },
      { status: 500 },
    );
  }

  const parsed = summaryRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, message: "Nieprawidłowe dane kart." }, { status: 400 });

  const meter = createCostMeter();
  try {
    const summary = await summarizeTrip(usage.language(createOpenRouter({ apiKey, fetch: meter.fetch })(model, { usage: { include: true } })), parsed.data);
    return Response.json({ ok: true, summary, cost: await meter.cost() });
  } catch (error) {
    console.error("Błąd podsumowania podróży:", error);
    return Response.json({ ok: false, message: describeModelError(error, "chat"), cost: await meter.cost() }, { status: 502 });
  }
}
