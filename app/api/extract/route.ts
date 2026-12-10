import { usageTracker } from "../../../lib/usage";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { requireSession } from "../../../lib/auth/user";
import { checkRateLimit } from "../../../lib/auth/rate-limit";
import { validateImageDataUrl } from "../../../lib/images";
import { extractDocument } from "../../../lib/extract-document";
import { getUsdPlnRate } from "../../../lib/cost";

export async function POST(req: Request) {
  // Najpierw sesja — bez niej nie dotykamy OpenRouter.
  const denied = await requireSession();
  if (denied) return denied;
  const usage = usageTracker();
  const limited = await checkRateLimit("/api/extract", process.env.OPENROUTER_MODEL, usage);
  if (limited) return limited;

  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;
  if (!apiKey || !model) {
    return Response.json(
      { ok: false, message: "Brak konfiguracji: uzupełnij OPENROUTER_API_KEY i OPENROUTER_MODEL w pliku .env.local." },
      { status: 500 },
    );
  }

  // Z przeglądarki bierzemy tylko zdjęcie; wszystko inne w body jest ignorowane.
  const body = await req.json().catch(() => null);
  const problem = validateImageDataUrl(body?.mediaType, body?.image);
  if (problem) {
    return Response.json({ ok: false, message: problem }, { status: 400 });
  }

  const base64 = (body.image as string).slice((body.image as string).indexOf(",") + 1);
  const result = await extractDocument(usage.language(createOpenRouter({ apiKey })(model, { usage: { include: true } })), {
    base64,
    mediaType: body.mediaType,
  });
  if (!result.ok) return Response.json(result, { status: (result as { status: number }).status });
  const cost = (result as { cost?: object }).cost;
  return Response.json({ ...result, cost: cost && { ...cost, usdPln: await getUsdPlnRate() } });
}
