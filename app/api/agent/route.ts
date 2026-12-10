import { usageTracker, type UsageTracker } from "../../../lib/usage";
import {
  streamText,
  UIMessage,
  consumeStream,
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  isStepCount,
  toUIMessageStream,
} from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSession } from "../../../lib/auth/user";
import { getUser } from "../../../lib/auth/user";
import { takeQuota } from "../../../lib/rate-limit";
import { logSecurityEvent } from "../../../lib/security-events";
import { recordEvent } from "../../../lib/auth/security-log";
import { checkRateLimit } from "../../../lib/auth/rate-limit";
import { getUserDb } from "../../../lib/auth/user-db";
import { MAX_MESSAGE_LENGTH, hasOnlyConversationRoles, readAnalyzeMessage } from "../../../lib/request-guards";
import { describeModelError, findInvalidImagePart, IMAGE_MODEL_ID } from "../../../lib/images";
import { LAST_STEP_INSTRUCTIONS, MAX_STEPS, AGENT_INSTRUCTIONS } from "../../../lib/chat-instructions";
import { czas, dataZaDni } from "../../../lib/current-time";
import { waluty } from "../../../lib/nbp-rates";
import { policzCene } from "../../../lib/price";
import { swieta, swietaWKraju } from "../../../lib/holidays";
import { createImageTool } from "../../../lib/image-tool";
import { pogoda } from "../../../lib/weather";
import { wikipedia } from "../../../lib/wikipedia";
import { kalkulator } from "../../../lib/calculator";
import { createNotesTool } from "../../../lib/notes";
import { createDiagnosticsTool } from "../../../lib/diagnostics";
import { kartaDnia } from "../../../lib/tarot";
import { pogodaKosmiczna } from "../../../lib/space-weather";
import { radaNaDzis } from "../../../lib/advice";
import { roastMe } from "../../../lib/roast";
import { analysisResponse, analyzeMessage } from "../../../lib/analyze";
import { prepareHistory } from "../../../lib/chat-history";
import { loadProfile, profileInstructions } from "../../../lib/profile";
import { createProfileTool } from "../../../lib/profile-tool";
import { isConversationId, messageContent, saveExchange, titleFromText } from "../../../lib/conversations";
import { startRun, watchRun } from "../../../lib/conversation-runs";
import { nameConversation } from "../../../lib/conversation-title";
import { getSupabase } from "../../../lib/supabase";
import { createKnowledgeTool, formatKnowledgeContext, lookupKnowledge } from "../../../lib/knowledge-tool";
import { getQueryEmbedder, webSearchTool } from "../../../lib/model";
import { createZachetaTool } from "../../../lib/zacheta-tool";
import { createChatMetadata } from "../../../lib/step-limit";
import { createCostMeter, getUsdPlnRate } from "../../../lib/cost";
import { MAX_TASK_MS, createTaskBudget } from "../../../lib/agent-limits";
import { after } from "next/server";
import { chatProblem, dropRejectedMessages, messageProblem, rejectionReason } from "../../../lib/input-guard";
import { BLOCKED_ANSWER, collectChecked, leaksInValue } from "../../../lib/output-guard";
import { hasBankAccount } from "../../../lib/topic-rules";

// Zapas ponad limit zadania, po którym zegar sam zamyka pracę w tle, gdyby strumień nie dotarł do końca.
const RUN_GUARD_EXTRA_MS = 30_000;
// Tyle znaków wiadomości klienta idzie do wyszukiwania w bazie wiedzy w trybie analizy (do analizy model dostaje całość).
const ANALYSIS_QUERY_MAX = 1000;

// Jeden endpoint, dwa tryby: "chat" (streaming + narzędzia) i "analyze" (wynik strukturalny JSON).
export async function POST(req: Request) {
  // Najpierw sesja — bez niej nie dotykamy OpenRouter, niezależnie od trybu.
  const denied = await requireSession();
  if (denied) return denied;
  const usage = usageTracker();
  const limited = await checkRateLimit("/api/agent", process.env.OPENROUTER_MODEL, usage);
  if (limited) return limited;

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
  if (body?.mode === "chat") return chat(req, body, apiKey, model, usage);
  if (body?.mode === "analyze") return analyze(body, apiKey, model, usage);
  return Response.json({ ok: false, message: 'Nieznany tryb. Dozwolone: "chat" albo "analyze".' }, { status: 400 });
}

async function analyze(body: unknown, apiKey: string, model: string, usage: UsageTracker) {
  const message = readAnalyzeMessage(body);
  if (message === null) {
    await recordEvent("odrzucone wejście", "pusta albo za długa wiadomość");
    return Response.json(
      { ok: false, code: "bad_request", message: `Wklej wiadomość klienta (od 1 do ${MAX_MESSAGE_LENGTH} znaków).` },
      { status: 400 },
    );
  }
  const rejected = messageProblem(message);
  if (rejected) {
    await recordEvent("odrzucone wejście", rejectionReason(rejected));
    return Response.json({ ok: false, code: "rejected", message: rejected }, { status: 400 });
  }
  // require_parameters: tylko dostawcy obsługujący response_format (structured output).
  const meter = createCostMeter();
  const openrouter = createOpenRouter({ apiKey, fetch: meter.fetch });
  // Ten tryb nie ma narzędzi, więc fakty firmy z bazy wiedzy dostaje z góry (sesja była sprawdzona na początku POST).
  const knowledge = formatKnowledgeContext(
    await lookupKnowledge(getSupabase(), getQueryEmbedder(meter.fetch, usage), message.slice(0, ANALYSIS_QUERY_MAX)),
  );
  const result = await analyzeMessage(usage.language(openrouter(model, { usage: { include: true }, provider: { require_parameters: true } })), message, knowledge);
  // Filtr wyjścia: szkic ze znacznikiem, fragmentem instrukcji albo numerem konta nie wychodzi z serwera.
  if (leaksInValue(result) || hasBankAccount(JSON.stringify(result).replaceAll("\\n", " "))) {
    await recordEvent("zatrzymana odpowiedź", "analiza: niedozwolona treść w szkicu");
    return Response.json({ ok: false, code: "blocked", message: BLOCKED_ANSWER, cost: await meter.cost() }, { status: 422 });
  }
  return analysisResponse(result, await meter.cost());
}

async function chat(
  req: Request,
  body: { messages?: unknown; conversationId?: unknown },
  apiKey: string,
  model: string,
  usage: UsageTracker,
) {
  // Cała dotychczasowa rozmowa przychodzi z przeglądarki, więc sprawdzamy role i zdjęcia.
  const messages = body.messages as UIMessage[];
  if (!hasOnlyConversationRoles(messages)) {
    return new Response("Niedozwolona rola wiadomości. Instrukcję systemową ustawia tylko serwer.", { status: 400 });
  }
  const invalidImage = findInvalidImagePart(messages);
  if (invalidImage) return new Response(invalidImage, { status: 400 });
  // Walidacja przed zapisem „w toku” i przed modelem: odrzucona wiadomość nie trafia ani do bazy, ani dalej.
  const rejected = chatProblem(messages);
  if (rejected) {
    await recordEvent("odrzucone wejście", rejectionReason(rejected));
    return new Response(rejected, { status: 400 });
  }
  // Id rozmowy wymyśla przeglądarka; bez poprawnego uuid czat działa, tylko nic się nie zapisuje.
  const conversationId = isConversationId(body.conversationId) ? body.conversationId : null;

  // Praca w tle: od teraz odpowiedź kończy się na serwerze nawet po zmianie rozmowy, F5 albo zamknięciu karty.
  // Bez bazy (albo gdy zapis stanu się nie uda) wracamy do dawnego trybu: zerwane połączenie przerywa odpowiedź.
  let run: ReturnType<typeof watchRun> | null = null;
  // Rozmowy, wiadomości i profil zapisuje klient ZALOGOWANEJ OSOBY (baza pilnuje, żeby widziała i zmieniała tylko swoje wiersze).
  // Tworzony raz, zaraz po bramce sesji: nie czyta ciasteczek, więc działa też po wysłaniu odpowiedzi (praca w tle, zapis na końcu).
  const userDb = await getUserDb();
  // Kto pyta — potrzebne narzędziu obrazów do licznika; czytane teraz, bo narzędzie działa już w trakcie strumienia.
  const caller = await getUser();
  const question = messages.at(-1);
  const questionText = question?.role === "user" ? messageContent(question) : "";
  if (userDb && conversationId && questionText) {
    try {
      const started = await startRun(userDb, { conversationId, title: titleFromText(questionText), pendingText: questionText });
      if (started === "foreign") {
        // Id rozmowy wymyśla przeglądarka; to należy do kogoś innego. 404, żeby nie zdradzać, że taka rozmowa istnieje.
        return new Response("Nie znaleziono tej rozmowy.", { status: 404 });
      }
      if (started === "busy") {
        return new Response("Agent nadal odpowiada na poprzednią wiadomość w tej rozmowie. Poczekaj na odpowiedź albo kliknij Stop.", {
          status: 409,
        });
      }
      const watcher = watchRun(userDb, conversationId, MAX_TASK_MS + RUN_GUARD_EXTRA_MS);
      run = watcher;
      // Funkcja nie może zasnąć, zanim odpowiedź zostanie zapisana, także gdy przeglądarka już się rozłączyła.
      after(() => watcher.done);
    } catch (error) {
      console.warn("Nie udało się oznaczyć pracy w tle — odpowiedź działa tylko przy otwartej karcie:", error);
    }
  }

  try {
    return await streamChat({ req, messages, conversationId, run, apiKey, model, userDb, caller, usage });
  } catch (error) {
    await run?.end(); // błąd przed startem strumienia nie może zostawić rozmowy „w toku”
    throw error;
  }
}

async function streamChat({
  req,
  messages,
  conversationId,
  run,
  apiKey,
  model,
  userDb,
  caller,
  usage,
}: {
  req: Request;
  messages: UIMessage[];
  conversationId: string | null;
  run: ReturnType<typeof watchRun> | null;
  apiKey: string;
  model: string;
  userDb: SupabaseClient | null;
  caller: Awaited<ReturnType<typeof getUser>>;
  usage: UsageTracker;
}) {
  // Profil ZALOGOWANEJ OSOBY z bazy (jeden wiersz na użytkownika; klient userDb widzi tylko jej wiersz), wczytywany przed każdą odpowiedzią.
  // Brak bazy lub wiersza = pusty profil. Trafia do instrukcji jako dane, nie polecenia.
  const profileNote = profileInstructions(await loadProfile(userDb));
  // Baza wiedzy jest na razie wspólna dla wszystkich i czytana kluczem secret (tabele documents i chunks nie mają polityk dla użytkowników).
  const db = getSupabase();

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

  // Embeddingi wyszukiwań w bazie wiedzy to osobne płatne zapytania — doliczane do kosztu odpowiedzi.
  const embeddingMeter = createCostMeter();

  // Budżet zadania: kroki, wywołania narzędzi i czas liczone od tej chwili.
  const budget = createTaskBudget({ maxSteps: MAX_STEPS });

  // Obraz z narzędzia to osobne wywołanie z własnym wierszem w api_usage, więc ma własny tracker.
  const imageUsage = usageTracker();
  // Blokady w trakcie odpowiedzi (filtr wyjścia, odmowa zapisu) — z osobą odczytaną przed startem strumienia.
  const stopped = (reason: string) => logSecurityEvent(db, caller, "zatrzymana odpowiedź", reason);

  const tools = budget.guard({
    web_search: webSearchTool(openrouter),
    pogoda,
    waluty,
    swieta,
    wikipedia,
    kalkulator,
    czas,
    notatki: createNotesTool(userDb, () => stopped("zapis notatki z niedozwoloną treścią")),
    zapiszProfil: createProfileTool(userDb, () => stopped("zapis profilu z niedozwoloną treścią")),
    searchKnowledge: createKnowledgeTool(db, getQueryEmbedder(embeddingMeter.fetch, usage)),
    zacheta: createZachetaTool(db),
    diagnostyka: createDiagnosticsTool({ modelId: model, maxSteps: MAX_STEPS, toolNames: () => Object.keys(tools) }),
    dataZaDni,
    policzCene,
    swietaWKraju,
    kartaDnia,
    pogodaKosmiczna,
    radaNaDzis,
    roastMe,
    generujObraz: createImageTool(
      imageUsage.image(imageProvider.imageModel(IMAGE_MODEL_ID)),
      () => reportedImageModel,
      () => reportedImageCost,
      // Każdy obraz z narzędzia to osobne płatne wywołanie, więc ma własny wiersz w liczniku.
      () => takeQuota(db, caller, "/api/agent: generujObraz", IMAGE_MODEL_ID, imageUsage),
    ),
    // Obraz generuje się dłużej niż 10 s i ma własną obsługę błędów — bez nakładki.
  }, ["generujObraz"]);

  const result = streamText({
    // usage.include: OpenRouter dołącza koszt kroku (USD) do odpowiedzi.
    model: usage.language(openrouter(model, { usage: { include: true } })),
    instructions: AGENT_INSTRUCTIONS + profileNote,
    // tools tutaj = toModelOutput działa też dla obrazów z wcześniejszych wiadomości w historii.
    // prepareHistory: bez przerwanych wywołań narzędzi, ze znacznikiem przy odpowiedziach zatrzymanych „Stop”.
    messages: await convertToModelMessages(prepareHistory(dropRejectedMessages(messages)), { tools }),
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
    // Z pracą w tle model zatrzymuje dopiero Stop (przez bazę), a zerwane połączenie nie — odpowiedź ma się dokończyć.
    // Bez niej „Stop” zrywa połączenie i przekazujemy to dalej, żeby model i narzędzia też przestały.
    abortSignal: run?.signal ?? req.signal,
    // Twardy bezpiecznik — normalnie ostatni krok zaczyna się wcześniej (patrz FINAL_ANSWER_RESERVE_MS).
    timeout: { totalMs: MAX_TASK_MS },
  });

  const answer = toUIMessageStream({
    stream: result.stream,
    sendSources: true,
    messageMetadata: createChatMetadata(MAX_STEPS, { usdPln, stopReason: budget.stopReason, extra: embeddingMeter.spent }),
    onError: (error) => {
      console.error("Błąd OpenRouter:", error);
      return describeModelError(error, "chat");
    },
  });

  return createUIMessageStreamResponse({
    stream: createUIMessageStream({
      // Filtr wyjścia: najpierw cała odpowiedź, potem sprawdzenie, dopiero potem wysyłka (lib/output-guard.ts).
      execute: ({ writer }) => collectChecked(answer, (chunk) => writer.write(chunk), stopped),
      onError: (error) => {
        console.error("Błąd odpowiedzi czatu:", error);
        return describeModelError(error, "chat");
      },
      // Zapis raz, po zakończeniu odpowiedzi (także po „Stop”): ostatnie pytanie użytkownika + gotowa odpowiedź.
      // responseMessage powstaje z tego, co przeszło przez filtr, więc do bazy nie trafi nic zablokowanego.
      // Błąd bazy nie psuje czatu — odpowiedź i tak już dotarła do przeglądarki. Na końcu zawsze zamykamy pracę w tle.
      onEnd: async ({ responseMessage }) => {
        try {
          const question = messages.at(-1);
          if (userDb && conversationId && question?.role === "user") {
            const saved = await saveExchange(userDb, { conversationId, user: question, assistant: responseMessage });
            // Tytuł z modelu dopiero po pierwszej odpowiedzi i bez opóźniania odpowiedzi: dokańcza się już po jej wysłaniu.
            if (saved.firstExchange && run) {
              run.track(
                nameConversation(userDb, {
                  model: usage.language(openrouter(model)),
                  conversationId,
                  question: messageContent(question),
                  answer: messageContent(responseMessage),
                }),
              );
            }
          }
        } catch (error) {
          console.error("Nie udało się zapisać rozmowy:", error);
        } finally {
          await run?.end();
        }
      },
    }),
    // Dokończa odczyt strumienia po przerwaniu — bez tego zerwane połączenie może wisieć.
    consumeSseStream: consumeStream,
  });
}
