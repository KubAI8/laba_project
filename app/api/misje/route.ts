import { usageTracker } from "../../../lib/usage";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { RetryError } from "ai";
import { requireSession } from "../../../lib/auth/user";
import { checkRateLimit } from "../../../lib/auth/rate-limit";
import { describeModelError } from "../../../lib/images";
import { findMission, readMissionRequest } from "../../../lib/missions";
import { listMissionRuns, saveMissionRun } from "../../../lib/mission-runs";
import { getUserDb } from "../../../lib/auth/user-db";
import { webSearchTool } from "../../../lib/model";
import { runMission, type MissionReport } from "../../../lib/run-mission";
import { createCostMeter } from "../../../lib/cost";

// Misja trwa do minuty; limit funkcji z zapasem, żeby serwer zdążył odpowiedzieć własnym komunikatem.
export const maxDuration = 90;

// Pięć ostatnich zapisanych wykonań misji: GET /api/misje?mission=notatki
export async function GET(req: Request) {
  const denied = await requireSession();
  if (denied) return denied;

  const mission = findMission(new URL(req.url).searchParams.get("mission"));
  if (!mission?.saveRuns) return Response.json({ ok: false, message: "Ta misja nie zapisuje wyników." }, { status: 400 });
  const db = await getUserDb();
  if (!db) return Response.json({ ok: false, message: "Brak połączenia z bazą." }, { status: 503 });
  try {
    return Response.json({ ok: true, runs: await listMissionRuns(db, mission.id) });
  } catch (error) {
    console.warn("Nie udało się wczytać wykonań misji:", error);
    return Response.json({ ok: false, message: "Nie udało się wczytać zapisanych wyników." }, { status: 502 });
  }
}

// Zapis klientem zalogowanej osoby. Błąd bazy nie zabiera wyniku — wraca tylko ostrzeżenie.
async function keepRun(mission: string, values: Record<string, string>, report: MissionReport): Promise<string | undefined> {
  const warning = "Wynik jest poniżej, ale nie udało się go zapisać — skopiuj go, jeśli chcesz go zachować.";
  const db = await getUserDb();
  if (!db) return warning;
  try {
    await saveMissionRun(db, mission, values, report);
  } catch (error) {
    console.warn("Nie udało się zapisać wykonania misji:", error);
    return warning;
  }
}

export async function POST(req: Request) {
  // Najpierw sesja — bez niej nie czytamy treści i nie dotykamy OpenRouter.
  const denied = await requireSession();
  if (denied) return denied;
  const usage = usageTracker();
  const limited = await checkRateLimit("/api/misje", process.env.OPENROUTER_MODEL, usage);
  if (limited) return limited;

  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;
  if (!apiKey || !model) {
    return Response.json(
      { ok: false, message: "Brak konfiguracji: uzupełnij OPENROUTER_API_KEY i OPENROUTER_MODEL w pliku .env.local." },
      { status: 500 },
    );
  }

  const request = readMissionRequest(await req.json().catch(() => null));
  if (request.ok === false) return Response.json(request, { status: 400 });

  const meter = createCostMeter();
  const openrouter = createOpenRouter({ apiKey, fetch: meter.fetch });
  try {
    const result = await runMission({
      mission: request.mission,
      values: request.values,
      researchModel: usage.language(openrouter(model, { usage: { include: true } })),
      writeModel: usage.language(openrouter(model, { usage: { include: true }, provider: { require_parameters: true } })),
      tools: { web_search: webSearchTool(openrouter) },
    });
    const cost = await meter.cost();
    if (result.ok === false) return Response.json({ ok: false, message: result.message, cost }, { status: result.status });
    // Prośby o uzupełnienie danych nie są wynikiem, więc ich nie zapisujemy.
    const saveWarning =
      request.mission.saveRuns && !result.report.request ? await keepRun(request.mission.id, request.values, result.report) : undefined;
    // Data i godzina wykonania pochodzą z serwera.
    return Response.json({ ...result, saveWarning, executedAt: new Date().toISOString(), cost });
  } catch (error) {
    console.error("Błąd misji:", error);
    const cause = RetryError.isInstance(error) ? error.lastError : error;
    const timedOut = cause instanceof Error && (cause.name === "TimeoutError" || cause.name === "AbortError");
    return Response.json(
      { ok: false, cost: await meter.cost(), message: timedOut ? "Misja trwała ponad minutę i została przerwana. Spróbuj ponownie." : describeModelError(cause, "chat") },
      { status: timedOut ? 504 : 502 },
    );
  }
}
