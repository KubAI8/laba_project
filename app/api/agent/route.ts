import {
  streamText,
  UIMessage,
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  toUIMessageStream,
} from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "../../../lib/session";
import { MAX_MESSAGE_LENGTH, hasOnlyConversationRoles, readAnalyzeMessage } from "../../../lib/request-guards";
import { describeModelError, findInvalidImagePart, IMAGE_MODEL_ID } from "../../../lib/images";
import { LAST_STEP_INSTRUCTIONS, MAX_STEPS, STUDIO_NOVA_INSTRUCTIONS } from "../../../lib/chat-instructions";
import { aktualnyCzas, dataZaDni } from "../../../lib/current-time";
import { kursyWalut } from "../../../lib/nbp-rates";
import { policzCene } from "../../../lib/price";
import { swietaWKraju } from "../../../lib/holidays";
import { createImageTool } from "../../../lib/image-tool";
import { analysisResponse, analyzeMessage } from "../../../lib/analyze";
import { createChatMetadata } from "../../../lib/step-limit";
import { getUsdPlnRate } from "../../../lib/cost";

// Jeden endpoint, dwa tryby: "chat" (streaming + narzędzia) i "analyze" (wynik strukturalny JSON).
export async function POST(req: Request) {
  // Najpierw sesja — bez niej nie dotykamy OpenRouter, niezależnie od trybu.
  const cookieStore = await cookies();
  if (!isValidSession(cookieStore.get(SESSION_COOKIE)?.value)) {
    return Response.json({ ok: false, message: "Brak dostępu. Zaloguj się hasłem warsztatowym." }, { status: 401 });
  }

  // Klucz czytamy tylko tutaj, na serwerze — nigdy nie trafia do przeglądarki.
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;
  if (!apiKey || !model) {
    return Response.json(
      {
        ok: false,
        message:
          "Brak konfiguracji: uzupełnij OPENROUTER_API_KEY i OPENROUTER_MODEL w pliku .env.local, a potem zrestartuj serwer.",
      },
      { status: 500 },
    );
  }

  const body = await req.json().catch(() => null);
  if (body?.mode === "chat") return chat(body, apiKey, model);
  if (body?.mode === "analyze") return analyze(body, apiKey, model);
  return Response.json({ ok: false, message: 'Nieznany tryb. Dozwolone: "chat" albo "analyze".' }, { status: 400 });
}

async function analyze(body: unknown, apiKey: string, model: string) {
  const message = readAnalyzeMessage(body);
  if (message === null) {
    return Response.json(
      { ok: false, code: "bad_request", message: `Wklej wiadomość klienta (od 1 do ${MAX_MESSAGE_LENGTH} znaków).` },
      { status: 400 },
    );
  }
  // require_parameters: tylko dostawcy obsługujący response_format (structured output).
  const openrouter = createOpenRouter({ apiKey });
  const result = await analyzeMessage(openrouter(model, { provider: { require_parameters: true } }), message);
  return analysisResponse(result);
}

async function chat(body: { messages?: unknown }, apiKey: string, model: string) {
  // Cała dotychczasowa rozmowa przychodzi z przeglądarki, więc sprawdzamy role i zdjęcia.
  const messages = body.messages as UIMessage[];
  if (!hasOnlyConversationRoles(messages)) {
    return new Response("Niedozwolona rola wiadomości. Instrukcję systemową ustawia tylko serwer.", { status: 400 });
  }
  const invalidImage = findInvalidImagePart(messages);
  if (invalidImage) return new Response(invalidImage, { status: 400 });

  const openrouter = createOpenRouter({ apiKey });
  // Kurs USD/PLN do pokazania kosztu w złotówkach (z pamięci — NBP odpytywany raz dziennie).
  const usdPln = await getUsdPlnRate();

  // Provider obrazów zwraca w modelId to, o co prosiliśmy — podglądamy pole "model" z odpowiedzi API.
  let reportedImageModel: string | undefined;
  let reportedImageCost: number | undefined;
  const imageProvider = createOpenRouter({
    apiKey,
    fetch: async (input, init) => {
      const response = await fetch(input, init);
      const json = await response.clone().json().catch(() => null);
      if (typeof json?.model === "string") reportedImageModel = json.model;
      if (typeof json?.usage?.cost === "number") reportedImageCost = json.usage.cost;
      return response;
    },
  });

  const tools = {
    // Wyszukiwanie wykonuje OpenRouter po swojej stronie; "native" = wyszukiwarka dostawcy modelu.
    web_search: openrouter.tools.webSearch({ maxResults: 3, engine: "native" }),
    aktualnyCzas,
    dataZaDni,
    kursyWalut,
    policzCene,
    swietaWKraju,
    generujObraz: createImageTool(
      imageProvider.imageModel(IMAGE_MODEL_ID),
      () => reportedImageModel,
      () => reportedImageCost,
    ),
  };

  const result = streamText({
    // usage.include: OpenRouter dołącza koszt kroku (USD) do odpowiedzi.
    model: openrouter(model, { usage: { include: true } }),
    instructions: STUDIO_NOVA_INSTRUCTIONS,
    // tools tutaj = toModelOutput działa też dla obrazów z wcześniejszych wiadomości w historii.
    messages: await convertToModelMessages(messages, { tools }),
    tools,
    stopWhen: isStepCount(MAX_STEPS),
    // Kroki liczone od 0. W ostatnim wyłączamy narzędzia, żeby model zawsze napisał tekst.
    prepareStep: ({ stepNumber }) =>
      stepNumber === MAX_STEPS - 1 ? { toolChoice: "none", instructions: LAST_STEP_INSTRUCTIONS } : undefined,
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      sendSources: true,
      messageMetadata: createChatMetadata(MAX_STEPS, { usdPln }),
      onError: (error) => {
        console.error("Błąd OpenRouter:", error);
        return describeModelError(error, "chat");
      },
    }),
  });
}
