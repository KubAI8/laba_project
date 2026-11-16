import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "../../../lib/session";
import { validateImageDataUrl } from "../../../lib/images";
import { extractDocument } from "../../../lib/extract-document";
import { getUsdPlnRate } from "../../../lib/cost";

export async function POST(req: Request) {
  // Najpierw sesja — bez niej nie dotykamy OpenRouter.
  const cookieStore = await cookies();
  if (!isValidSession(cookieStore.get(SESSION_COOKIE)?.value)) {
    return Response.json({ ok: false, message: "Brak dostępu. Zaloguj się hasłem warsztatowym." }, { status: 401 });
  }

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
  const result = await extractDocument(createOpenRouter({ apiKey })(model, { usage: { include: true } }), {
    base64,
    mediaType: body.mediaType,
  });
  if (!result.ok) return Response.json(result, { status: (result as { status: number }).status });
  const cost = (result as { cost?: object }).cost;
  return Response.json({ ...result, cost: cost && { ...cost, usdPln: await getUsdPlnRate() } });
}
