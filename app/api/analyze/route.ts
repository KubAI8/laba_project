import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "../../../lib/session";
import { analysisResponse, analyzeMessage } from "../../../lib/analyze";
import { MAX_MESSAGE_LENGTH, readAnalyzeMessage } from "../../../lib/request-guards";

export async function POST(req: Request) {
  // Najpierw sesja — bez niej nie dotykamy OpenRouter.
  const cookieStore = await cookies();
  if (!isValidSession(cookieStore.get(SESSION_COOKIE)?.value)) {
    return Response.json(
      { ok: false, code: "unauthorized", message: "Brak dostępu. Zaloguj się hasłem warsztatowym." },
      { status: 401 },
    );
  }

  // Klucz czytamy tylko tutaj, na serwerze — nigdy nie trafia do przeglądarki.
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;
  if (!apiKey || !model) {
    return Response.json(
      {
        ok: false,
        code: "config",
        message:
          "Brak konfiguracji: uzupełnij OPENROUTER_API_KEY i OPENROUTER_MODEL w pliku .env.local, a potem zrestartuj serwer.",
      },
      { status: 500 },
    );
  }

  const message = readAnalyzeMessage(await req.json().catch(() => null));
  if (message === null) {
    return Response.json(
      {
        ok: false,
        code: "bad_request",
        message: `Wklej wiadomość klienta (od 1 do ${MAX_MESSAGE_LENGTH} znaków).`,
      },
      { status: 400 },
    );
  }

  // require_parameters: OpenRouter wybiera tylko dostawców obsługujących response_format,
  // zamiast po cichu wysłać zapytanie tam, gdzie schemat zostałby zignorowany.
  const openrouter = createOpenRouter({ apiKey });
  const result = await analyzeMessage(
    openrouter(model, { provider: { require_parameters: true } }),
    message,
  );
  return analysisResponse(result);
}
