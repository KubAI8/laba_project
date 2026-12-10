import { usageTracker } from "../../../../lib/usage";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { requireSession } from "../../../../lib/auth/user";
import { checkRateLimit } from "../../../../lib/auth/rate-limit";
import { compareRequestSchema, compareTrips } from "../../../../lib/travel-compare";
import { describeModelError } from "../../../../lib/images";
import { createCostMeter } from "../../../../lib/cost";

// Rekomendacja w trybie „Porównaj”: agent wybiera jedno z dwóch miast na podstawie kart.
export async function POST(req: Request) {
  // Najpierw sesja — bez niej nie wywołujemy modelu.
  const denied = await requireSession();
  if (denied) return denied;
  const usage = usageTracker();
  const limited = await checkRateLimit("/api/travel/compare", process.env.OPENROUTER_MODEL, usage);
  if (limited) return limited;

  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;
  if (!apiKey || !model) {
    return Response.json(
      { ok: false, message: "Brak konfiguracji: uzupełnij OPENROUTER_API_KEY i OPENROUTER_MODEL w pliku .env.local." },
      { status: 500 },
    );
  }

  const parsed = compareRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const sameCity = parsed.error.issues.some((issue) => issue.message === "Podaj dwa różne miasta.");
    return Response.json(
      { ok: false, message: sameCity ? "Podaj dwa różne miasta." : "Nieprawidłowe dane kart." },
      { status: 400 },
    );
  }

  const meter = createCostMeter();
  try {
    // require_parameters: tylko dostawcy obsługujący structured output — tak samo jak przy analizie wiadomości.
    const openrouter = createOpenRouter({ apiKey, fetch: meter.fetch });
    const comparison = await compareTrips(usage.language(openrouter(model, { usage: { include: true }, provider: { require_parameters: true } })), parsed.data);
    return Response.json({ ok: true, ...comparison, cost: await meter.cost() });
  } catch (error) {
    console.error("Błąd porównania podróży:", error);
    return Response.json({ ok: false, message: describeModelError(error, "chat"), cost: await meter.cost() }, { status: 502 });
  }
}
