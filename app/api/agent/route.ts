import {
  streamText,
  UIMessage,
  consumeStream,
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  toUIMessageStream,
} from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { requireSession } from "../../../lib/session";
import { MAX_MESSAGE_LENGTH, hasOnlyConversationRoles, readAnalyzeMessage } from "../../../lib/request-guards";
import { describeModelError, findInvalidImagePart, IMAGE_MODEL_ID } from "../../../lib/images";
import { LAST_STEP_INSTRUCTIONS, MAX_STEPS, STUDIO_NOVA_INSTRUCTIONS } from "../../../lib/chat-instructions";
import { czas, dataZaDni } from "../../../lib/current-time";
import { waluty } from "../../../lib/nbp-rates";
import { policzCene } from "../../../lib/price";
import { swieta, swietaWKraju } from "../../../lib/holidays";
import { createImageTool } from "../../../lib/image-tool";
import { pogoda } from "../../../lib/weather";
import { wikipedia } from "../../../lib/wikipedia";
import { kalkulator } from "../../../lib/calculator";
import { notatki } from "../../../lib/notes";
import { createDiagnosticsTool } from "../../../lib/diagnostics";
import { kartaDnia } from "../../../lib/tarot";
import { pogodaKosmiczna } from "../../../lib/space-weather";
import { radaNaDzis } from "../../../lib/advice";
import { roastMe } from "../../../lib/roast";
import { analysisResponse, analyzeMessage } from "../../../lib/analyze";
import { prepareHistory } from "../../../lib/chat-history";
import { loadPreferences, preferencesInstructions } from "../../../lib/profile";
import { isConversationId, saveExchange } from "../../../lib/conversations";
import { getSupabase } from "../../../lib/supabase";
import { createChatMetadata } from "../../../lib/step-limit";
import { getUsdPlnRate } from "../../../lib/cost";
import { MAX_TASK_MS, createTaskBudget } from "../../../lib/agent-limits";

// Jeden endpoint, dwa tryby: "chat" (streaming + narzędzia) i "analyze" (wynik strukturalny JSON).
export async function POST(req: Request) {
  // Najpierw sesja — bez niej nie dotykamy OpenRouter, niezależnie od trybu.
  const denied = await requireSession();
  if (denied) return denied;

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
  if (body?.mode === "chat") return chat(req, body, apiKey, model);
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

async function chat(
  req: Request,
  body: { messages?: unknown; conversationId?: unknown },
  apiKey: string,
  model: string,
) {
  // Cała dotychczasowa rozmowa przychodzi z przeglądarki, więc sprawdzamy role i zdjęcia.
  const messages = body.messages as UIMessage[];
  if (!hasOnlyConversationRoles(messages)) {
    return new Response("Niedozwolona rola wiadomości. Instrukcję systemową ustawia tylko serwer.", { status: 400 });
  }
  const invalidImage = findInvalidImagePart(messages);
  if (invalidImage) return new Response(invalidImage, { status: 400 });
  // Id rozmowy wymyśla przeglądarka; bez poprawnego uuid czat działa, tylko nic się nie zapisuje.
  const conversationId = isConversationId(body.conversationId) ? body.conversationId : null;

  // Pamięć użytkownika z bazy (sesja już sprawdzona wyżej); brak bazy lub wiersza = brak preferencji.
  const profileNote = preferencesInstructions(await loadPreferences());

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

  // Budżet zadania: kroki, wywołania narzędzi i czas liczone od tej chwili.
  const budget = createTaskBudget({ maxSteps: MAX_STEPS });

  const tools = budget.guard({
    // Wyszukiwanie wykonuje OpenRouter po swojej stronie; "native" = wyszukiwarka dostawcy modelu.
    web_search: openrouter.tools.webSearch({ maxResults: 3, engine: "native" }),
    pogoda,
    waluty,
    swieta,
    wikipedia,
    kalkulator,
    czas,
    notatki,
    diagnostyka: createDiagnosticsTool({ modelId: model, maxSteps: MAX_STEPS, toolNames: () => Object.keys(tools) }),
    dataZaDni,
    policzCene,
    swietaWKraju,
    kartaDnia,
    pogodaKosmiczna,
    radaNaDzis,
    roastMe,
    generujObraz: createImageTool(
      imageProvider.imageModel(IMAGE_MODEL_ID),
      () => reportedImageModel,
      () => reportedImageCost,
    ),
    // Obraz generuje się dłużej niż 10 s i ma własną obsługę błędów — bez nakładki.
  }, ["generujObraz"]);

  const result = streamText({
    // usage.include: OpenRouter dołącza koszt kroku (USD) do odpowiedzi.
    model: openrouter(model, { usage: { include: true } }),
    instructions: STUDIO_NOVA_INSTRUCTIONS + profileNote,
    // tools tutaj = toModelOutput działa też dla obrazów z wcześniejszych wiadomości w historii.
    // prepareHistory: bez przerwanych wywołań narzędzi, ze znacznikiem przy odpowiedziach zatrzymanych „Stop”.
    messages: await convertToModelMessages(prepareHistory(messages), { tools }),
    tools,
    stopWhen: isStepCount(MAX_STEPS),
    // Kroki liczone od 0. Ostatni krok (limit kroków, wywołań albo czasu) jest bez narzędzi,
    // żeby model zawsze napisał tekst z tym, co udało się ustalić.
    prepareStep: ({ stepNumber, steps }) => {
      const toolCalls = steps.reduce((sum, step) => sum + step.toolCalls.length, 0);
      return budget.finalStepReason(stepNumber, toolCalls)
        ? { toolChoice: "none", instructions: LAST_STEP_INSTRUCTIONS + profileNote }
        : undefined;
    },
    // „Stop” w czacie zrywa połączenie — przekazujemy to dalej, żeby model i narzędzia też przestały.
    abortSignal: req.signal,
    // Twardy bezpiecznik — normalnie ostatni krok zaczyna się wcześniej (patrz FINAL_ANSWER_RESERVE_MS).
    timeout: { totalMs: MAX_TASK_MS },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      sendSources: true,
      messageMetadata: createChatMetadata(MAX_STEPS, { usdPln, stopReason: budget.stopReason }),
      // Zapis raz, po zakończeniu odpowiedzi (także po „Stop”): ostatnie pytanie użytkownika + gotowa odpowiedź.
      // Błąd bazy nie psuje czatu — odpowiedź i tak już dotarła do przeglądarki.
      onEnd: async ({ responseMessage }) => {
        const supabase = getSupabase();
        const question = messages.at(-1);
        if (!supabase || !conversationId || question?.role !== "user") return;
        try {
          await saveExchange(supabase, { conversationId, user: question, assistant: responseMessage });
        } catch (error) {
          console.error("Nie udało się zapisać rozmowy:", error);
        }
      },
      onError: (error) => {
        console.error("Błąd OpenRouter:", error);
        return describeModelError(error, "chat");
      },
    }),
    // Dokończa odczyt strumienia po przerwaniu — bez tego zerwane połączenie może wisieć.
    consumeSseStream: consumeStream,
  });
}
