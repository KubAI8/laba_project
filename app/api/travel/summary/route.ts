import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { requireSession } from "../../../../lib/auth/user";
import { summarizeTrip, summaryRequestSchema } from "../../../../lib/travel-summary";
import { describeModelError } from "../../../../lib/images";

// Podsumowanie od agenta pod kartami podróży: 2–3 zdania, co spakować i na co uważać.
export async function POST(req: Request) {
  // Najpierw sesja — bez niej nie wywołujemy modelu.
  const denied = await requireSession();
  if (denied) return denied;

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

  try {
    const summary = await summarizeTrip(createOpenRouter({ apiKey })(model), parsed.data);
    return Response.json({ ok: true, summary });
  } catch (error) {
    console.error("Błąd podsumowania podróży:", error);
    return Response.json({ ok: false, message: describeModelError(error, "chat") }, { status: 502 });
  }
}
