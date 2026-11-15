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
import { STUDIO_NOVA_RULES } from "../../../lib/studio-nova";
import { hasOnlyConversationRoles } from "../../../lib/request-guards";

// Instrukcja systemowa Studio Nova — żyje tylko na serwerze, nie w wiadomościach użytkownika.
const STUDIO_NOVA_INSTRUCTIONS = `${STUDIO_NOVA_RULES}

Na tym etapie odpowiadaj krótkim tekstem: propozycja odpowiedzi
do klienta oraz informacja, co wymaga sprawdzenia przez pracownika.
Stosuj format z poniższych przykładów: Kategoria, Szkic, Do sprawdzenia.
Przykłady pokazują format, a nie treść — kategorię dobieraj do nowej wiadomości.

Przykład 1
Klient: Proszę o ofertę dla 8 osób.
Kategoria: sales
Szkic: Dziękuję za wiadomość. Czy chodzi o osiem indywidualnych konsultacji,
czy o spotkanie grupowe? Po doprecyzowaniu przekażemy sprawę pracownikowi.
Do sprawdzenia: zakres i wycena oferty dla grupy; needs_review = true.

Przykład 2
Klient: Nie mogę się zalogować.
Kategoria: support
Szkic: Napisz proszę, jaki komunikat pojawia się podczas logowania.
Do sprawdzenia: przyczyna problemu z logowaniem; needs_review = true.`;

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
  if (!hasOnlyConversationRoles(messages)) {
    return new Response("Niedozwolona rola wiadomości. Instrukcję systemową ustawia tylko serwer.", {
      status: 400,
    });
  }

  const openrouter = createOpenRouter({ apiKey });

  const result = streamText({
    model: openrouter(model),
    // Instrukcja systemowa ustawiana na serwerze — użytkownik nie może jej podmienić.
    instructions: STUDIO_NOVA_INSTRUCTIONS,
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
