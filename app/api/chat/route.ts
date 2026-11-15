import {
  streamText,
  UIMessage,
  convertToModelMessages,
  createUIMessageStreamResponse,
  toUIMessageStream,
} from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "../../../lib/session";

export async function POST(req: Request) {
  // Najpierw sesja — bez niej nie dotykamy OpenRouter.
  const cookieStore = await cookies();
  if (!isValidSession(cookieStore.get(SESSION_COOKIE)?.value)) {
    return new Response("Brak dostępu. Zaloguj się hasłem warsztatowym.", {
      status: 401,
    });
  }

  // Klucz czytamy tylko tutaj, na serwerze — nigdy nie trafia do przeglądarki.
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;

  if (!apiKey || !model) {
    return new Response(
      "Brak konfiguracji: uzupełnij OPENROUTER_API_KEY i OPENROUTER_MODEL w pliku .env.local, a potem zrestartuj serwer.",
      { status: 500 },
    );
  }

  // Cała dotychczasowa rozmowa przychodzi z przeglądarki, więc model zna kontekst.
  const { messages }: { messages: UIMessage[] } = await req.json();

  const openrouter = createOpenRouter({ apiKey });

  const result = streamText({
    model: openrouter(model),
    // Instrukcja systemowa ustawiana na serwerze — użytkownik nie może jej podmienić.
    instructions:
      "Zawsze odpowiadaj wyłącznie po polsku, niezależnie od języka wiadomości użytkownika.",
    messages: await convertToModelMessages(messages),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      onError: (error) => {
        console.error("Błąd OpenRouter:", error);
        return "Model nie odpowiedział. Sprawdź klucz, nazwę modelu i saldo w OpenRouter.";
      },
    }),
  });
}
