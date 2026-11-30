"use client";

import Link from "next/link";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, getToolName, isToolUIPart, type FileUIPart, type UIMessage } from "ai";
import { SYNAPSE_EVENT, toolTone } from "../lib/neural-field";
import { DONE_GLOW_MS, hasRunningTool, phaseFor, type AgentPhase } from "../lib/agent-phase";
import PhasePill from "./phase-pill";
import PaletteHint from "./palette-hint";
import ChatMap from "./chat-map";
import { messageSelector } from "../lib/chat-map";
import { stepInfos } from "../lib/tool-detail";
import { distanceFromBottom, pinPlan, scrollState } from "../lib/pin-scroll";
import { motionDisabled } from "../lib/motion";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Analysis from "./analysis";
import TravelAssistant from "./travel-assistant";
import ImageLightbox, { type ZoomedImage } from "./image-lightbox";
import NewConversationButton from "./new-conversation-button";
import SiteNav from "./site-nav";
import { greetingText } from "../lib/greeting";
import { toolSteps } from "../lib/tool-labels";
import { collectKnowledgeQueries, collectKnowledgeSources, filterCitedSources } from "../lib/knowledge-sources";
import KnowledgeSources from "./knowledge-sources";
import ChatSidebar from "./chat-sidebar";
import AnswerPanel from "./answer-panel";
import AnswerText from "./answer-text";
import RowMenu from "./row-menu";
import BootSequence from "./boot-sequence";
import StarterCards from "./starter-cards";
import OnboardingCard from "./onboarding-card";
import type { OnboardingKey } from "../lib/onboarding";
import type { BootLine } from "../lib/boot";
import { formatRunStats, stopMessage } from "../lib/run-stats";
import type { StopReason } from "../lib/agent-limits";
import { ENERGY_REFERENCE_USD, energyPercent, formatCost, formatTokens, type Cost } from "../lib/cost-format";
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES, MAX_IMAGE_PROMPT_LENGTH } from "../lib/images";

type ChatMetadata = {
  fetchedAt?: number;
  steps?: number;
  // Czas całego zadania i powód zatrzymania, gdy agent nie skończył sam (limit kroków, wywołań lub czasu).
  durationMs?: number;
  stopReason?: StopReason;
  // Użytkownik kliknął „Stop” — zostaje to, co agent zdążył zrobić.
  stoppedByUser?: boolean;
  // Koszt odpowiedzi z OpenRouter (USD, pokazywany w $ i ¢) + kurs NBP do podpowiedzi.
  cost?: Cost;
  modelId?: string;
  // Wiadomości z generatora obrazów żyją tylko w przeglądarce — nie wysyłamy ich do czatu.
  kind?: "image-request" | "generated-image" | "extracted-json";
  // Styl i format, które serwer faktycznie nałożył na wygenerowany obraz.
  imageStyle?: string;
  // Wynik odczytu dokumentu (Vision → JSON) — pokazywany i pobierany jako plik.
  extracted?: { typ: string; pewnosc: string } & Record<string, unknown>;
};
type ChatMessage = UIMessage<ChatMetadata>;

// Obraz z narzędzia generujObraz (base64, nawet kilka MB) nie musi wracać na serwer z historią —
// model i tak widzi tylko „obraz wygenerowany” (toModelOutput). Wysyłamy wynik bez pliku.
function withoutGeneratedImages(message: ChatMessage): ChatMessage {
  return {
    ...message,
    parts: message.parts.map((part) =>
      part.type === "tool-generujObraz" && part.state === "output-available"
        ? { ...part, output: { ...(part.output as object), url: undefined } }
        : part,
    ),
  };
}

const transport = new DefaultChatTransport<ChatMessage>({
  api: "/api/agent",
  prepareSendMessagesRequest: ({ id, messages, body, trigger, messageId }) => ({
    body: {
      ...body,
      mode: "chat",
      id,
      trigger,
      messageId,
      messages: messages.filter((m) => !m.metadata?.kind).map(withoutGeneratedImages),
    },
  }),
});

type GeneratedImageOutput = { url?: string; mediaType: string; modelId?: string; style?: string };

// Zmniejszamy zdjęcie przed wysyłką: modelowi wystarczy ~1600 px, a mniejsze żądanie
// mieści się w limicie Vercel (4,5 MB) nawet po zakodowaniu base64.
const MAX_SIDE = 1600;
async function toResizedDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // przezroczyste PNG dostają białe tło zamiast czarnego
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

const DEFAULT_PHOTO_QUESTION = "Co jest na tym zdjęciu?";

// Podpowiedzi to same tematy z świata Studio Nova — styl (nexus, 1:1) dokłada serwer.
const IMAGE_PROMPT_SUGGESTIONS = [
  "Konsultacja online: konsultantka i klient rozmawiają przez wideorozmowę na laptopie",
  "Biuro Studio Nova: biurko z kawą, notesem i kalendarzem spotkań",
  "Logo Studio Nova: jasna gwiazda nad otwartym notesem",
];

// Pobranie JSON bez serwera: Blob w pamięci przeglądarki → link → klik.
function downloadJson(data: unknown, typ: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${typ}-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

// Suma kosztów za dziś — wygoda jednej przeglądarki, więc localStorage (z try/catch: tryb prywatny itp.).
const COST_KEY = "studio-nova-koszt-dzis";
type DailyCost = { date: string; costUsd: number; usdPln?: number };
const todayKey = () => new Date().toLocaleDateString("sv-SE"); // RRRR-MM-DD w lokalnej strefie

function readDailyCost(): DailyCost {
  try {
    const saved = JSON.parse(localStorage.getItem(COST_KEY) ?? "null") as DailyCost | null;
    if (saved?.date === todayKey()) return saved;
  } catch {}
  return { date: todayKey(), costUsd: 0 };
}

function CostLine({ cost }: { cost: Cost }) {
  return (
    <div
      className="msg-meta"
      title={`Koszt OpenRouter: $${cost.costUsd.toFixed(6)}${cost.usdPln ? ` · kurs NBP USD ${cost.usdPln}` : ""}`}
    >
      ≈ {formatCost(cost.costUsd)} · {formatTokens(cost.tokens)}
    </div>
  );
}

const EXTENSIONS: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

// Miniatura jako przycisk: klik powiększa obraz w czacie zamiast otwierać nową kartę.
const thumbButton = { padding: 0, border: "none", background: "none", cursor: "zoom-in", display: "block" } as const;

// Sigile narzędzi (monochromatyczne znaki geometryczne zamiast emoji, spójne z NEXUS 2100) na liście kroków; obok sigila pokazujemy nazwę (toolDisplayName).
// Nazwa narzędzia na liście kroków — wyszukiwanie po polsku, reszta tak jak w agencie.
const TOOL_DISPLAY_NAMES: Record<string, string> = { web_search: "wyszukiwanie", searchKnowledge: "baza wiedzy" };
const toolDisplayName = (name: string) => TOOL_DISPLAY_NAMES[name] ?? name;
const answerTextOf = (message: Pick<UIMessage, "parts">) => message.parts.map((part) => (part.type === "text" ? part.text : "")).join("\n");

const TOOL_LABELS: Record<string, string> = {
  web_search: "⌖",
  czas: "◷",
  dataZaDni: "▦",
  swietaWKraju: "◍",
  waluty: "⇄",
  swieta: "✦",
  pogoda: "≋",
  wikipedia: "§",
  kalkulator: "±",
  notatki: "≡",
  diagnostyka: "⌁",
  policzCene: "Σ",
  kartaDnia: "✧",
  pogodaKosmiczna: "✺",
  radaNaDzis: "❂",
  roastMe: "✹",
  zapiszProfil: "◎",
  searchKnowledge: "▤",
  zacheta: "❖",
  generujObraz: "▣",
};


// Co ile sekund czat pyta serwer, czy agent pracujący w tle już skończył.
const BACKGROUND_POLL_MS = 2000;

export default function Chat({
  travelDate,
  conversationId,
  initialMessages,
  running,
  pendingText,
  loadFailed,
  profileName,
  onboarding,
  bootLines,
}: {
  travelDate: string;
  // Rozmowa wczytana z bazy po odświeżeniu (albo nowy, pusty identyfikator). Zmiana rozmowy montuje czat od nowa.
  conversationId: string;
  initialMessages: UIMessage[];
  // Agent odpowiada w tle na pytanie pendingText (jeszcze niezapisane razem z odpowiedzią).
  running: boolean;
  pendingText: string | null;
  // Baza nie odpowiedziała przy wczytywaniu rozmowy — pokazujemy komunikat zamiast cichego, pustego czatu.
  loadFailed: boolean;
  // Imię z profilu do powitania w pustej rozmowie (null = nie podano).
  profileName: string | null;
  // „Odprawa załogi” na pierwsze wejście: pytania bez odpowiedzi w profilu i dotychczasowe odpowiedzi (null = nie pytamy).
  onboarding: { steps: OnboardingKey[]; answers: { persona: string | null; level: number | null } } | null;
  // Linie sekwencji startu (NEXUS 2100) z prawdziwymi danymi z serwera.
  bootLines: BootLine[];
}) {
  // Adres zawsze wskazuje bieżącą rozmowę, więc F5 wraca do niej, a nie do „ostatniej” z bazy.
  useEffect(() => {
    window.history.replaceState(null, "", `/?c=${conversationId}`);
  }, [conversationId]);
  const [backgroundRunning, setBackgroundRunning] = useState(running);
  const [mode, setMode] = useState<"chat" | "analysis" | "travel">("chat");
  const [input, setInput] = useState("");
  const [photo, setPhoto] = useState<FileUIPart | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [zoomed, setZoomed] = useState<ZoomedImage | null>(null);
  const [dailyCost, setDailyCost] = useState<DailyCost>({ date: todayKey(), costUsd: 0 });
  useEffect(() => setDailyCost(readDailyCost()), []); // dopiero w przeglądarce — serwer nie zna localStorage

  const addCost = useCallback((cost: Cost | undefined) => {
    if (!cost || cost.costUsd <= 0) return;
    setDailyCost(() => {
      const current = readDailyCost(); // świeży odczyt: nowy dzień albo druga karta
      const next = { date: current.date, costUsd: current.costUsd + cost.costUsd, usdPln: cost.usdPln ?? current.usdPln };
      try {
        localStorage.setItem(COST_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);
  const closeZoom = useCallback(() => setZoomed(null), []);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textInputRef = useRef<HTMLInputElement>(null);
  // Stan Reacta zmienia się dopiero po renderze — ref blokuje szybkie podwójne kliknięcie od razu.
  const generatingRef = useRef(false);
  const { messages, sendMessage, setMessages, status, error, stop } = useChat<ChatMessage>({
    transport,
    // Pytanie, na które agent odpowiada w tle, pokazujemy od razu — w bazie trafi razem z odpowiedzią.
    messages: [
      ...(initialMessages as ChatMessage[]),
      ...(running && pendingText
        ? [{ id: "pending-question", role: "user" as const, parts: [{ type: "text" as const, text: pendingText }] }]
        : []),
    ],
    onFinish: ({ message, isAbort }) => {
      addCost(message.metadata?.cost);
      if (!isAbort) return;
      // Stop przed pierwszym fragmentem odpowiedzi = w rozmowie nie ma jeszcze dymka agenta, więc go dodajemy.
      const stopped = { ...message, metadata: { ...message.metadata, stoppedByUser: true } };
      setMessages((current) =>
        current.some((m) => m.id === message.id)
          ? current.map((m) => (m.id === message.id ? stopped : m))
          : [...current, stopped],
      );
    },
  });
  const isAgentWorking = status === "submitted" || status === "streaming";

  // Agent pracuje w tle (wróciliśmy do rozmowy, w której odpowiedź jeszcze się pisze): pytamy serwer, aż skończy,
  // i wtedy podmieniamy rozmowę na zapisaną z bazy.
  useEffect(() => {
    if (!backgroundRunning) return;
    const timer = setInterval(async () => {
      const response = await fetch(`/api/conversations/${conversationId}`).catch(() => null);
      if (response?.status === 401) return window.location.reload(); // sesja wygasła — wracamy do logowania
      if (!response?.ok) return;
      const data = await response.json().catch(() => null);
      if (!data || data.running) return;
      setMessages(data.messages);
      setBackgroundRunning(false);
    }, BACKGROUND_POLL_MS);
    return () => clearInterval(timer);
  }, [backgroundRunning, conversationId, setMessages]);

  // Przewijanie: po wysłaniu wiadomości NOWE PYTANIE staje u góry okna (lib/pin-scroll.ts), a odpowiedź pisze się pod nim w dół i okno
  // nie przewija się samo — nowa wymiana nie miesza się ze starą odpowiedzią, którą można przewinąć wyżej. Gdy treść wychodzi
  // poza widok, jest przycisk „↓ Najnowsze”. Rozmowa wczytana z bazy (albo praca w tle) otwiera się na dole jak dotąd:
  // przyklejanie do końca działa, gdy pytanie nie jest przypięte i użytkownik jest przy dole.
  const chatBoxRef = useRef<HTMLDivElement>(null);
  const spacerRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const pinnedIdRef = useRef<string | null>(null);
  // Ostatnie pytanie użytkownika, które już widzieliśmy (undefined = pierwszy render): pytanie z wczytanej rozmowy nie jest „nowe”.
  const seenUserIdRef = useRef<string | null | undefined>(undefined);
  const [moreBelow, setMoreBelow] = useState(false);
  const lastUserId = [...messages].reverse().find((message) => message.role === "user")?.id ?? null;

  function applyScrollState(box: HTMLDivElement) {
    const spacer = spacerRef.current?.offsetHeight ?? 0;
    const next = scrollState({ pinned: pinnedIdRef.current !== null, spacer, distance: distanceFromBottom(box.scrollHeight, box.scrollTop, box.clientHeight) });
    if (!next.pinned) pinnedIdRef.current = null;
    stickToBottomRef.current = next.stick;
    setMoreBelow(next.moreBelow);
  }

  useLayoutEffect(() => {
    const box = chatBoxRef.current;
    if (!box) return;
    let justPinned = false;
    if (seenUserIdRef.current === undefined) seenUserIdRef.current = lastUserId;
    else if (lastUserId !== null && lastUserId !== seenUserIdRef.current) {
      seenUserIdRef.current = lastUserId;
      pinnedIdRef.current = lastUserId;
      justPinned = true;
    }
    const pinned = pinnedIdRef.current ? box.querySelector<HTMLElement>(messageSelector(pinnedIdRef.current)) : null;
    const spacer = spacerRef.current;
    if (pinned && spacer) {
      // offsetTop (nie getBoundingClientRect), bo wiadomość w chwili pojawienia się jest jeszcze w animacji z przesunięciem i obrotem.
      const plan = pinPlan(pinned.offsetTop, box.clientHeight, box.scrollHeight - spacer.offsetHeight);
      spacer.style.height = `${plan.spacer}px`;
      if (justPinned) box.scrollTo({ top: plan.scrollTop, behavior: motionDisabled() ? "auto" : "smooth" });
    } else {
      pinnedIdRef.current = null;
      if (spacer) spacer.style.height = "0px";
      if (stickToBottomRef.current) box.scrollTop = box.scrollHeight;
    }
    applyScrollState(box);
  }, [messages, lastUserId, status, isGenerating, isExtracting]); // eslint-disable-line react-hooks/exhaustive-deps

  function scrollToLatest() {
    const box = chatBoxRef.current;
    if (!box) return;
    pinnedIdRef.current = null;
    stickToBottomRef.current = true;
    setMoreBelow(false);
    box.scrollTo({ top: box.scrollHeight, behavior: motionDisabled() ? "auto" : "smooth" });
  }

  const isBusy = isAgentWorking || isGenerating || isExtracting || backgroundRunning;

  // Pasek boczny odświeża listę rozmów za każdym razem, gdy agent skończy odpowiedź (też ta z pracy w tle).
  const [answerTick, setAnswerTick] = useState(0);
  const wasWorkingRef = useRef(false);
  const working = isAgentWorking || backgroundRunning;
  useEffect(() => {
    if (working) wasWorkingRef.current = true;
    else if (wasWorkingRef.current) {
      wasWorkingRef.current = false;
      setAnswerTick((tick) => tick + 1);
    }
  }, [working]);

  // Żywe tło (NeuralField) i poświata pola wpisywania reagują na pracę agenta przez atrybut na <html>.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.agent = working ? "working" : "idle";
    return () => {
      delete root.dataset.agent;
    };
  }, [working]);

  // Synapsy: każde NOWE wywołanie narzędzia w trakcie pracy agenta wysyła impuls przez sieć w tle (NeuralField).
  // Wywołania już widoczne przy wczytaniu rozmowy oznaczamy jako widziane, więc stara historia nie „strzela”.
  const seenToolCallsRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    const firstRun = seenToolCallsRef.current === null;
    const seen = (seenToolCallsRef.current ??= new Set());
    // Nowe wywołania pojawiają się tylko w ostatniej wiadomości; pełny przegląd (oznaczenie historii jako widzianej) tylko za pierwszym razem.
    for (const message of firstRun ? messages : messages.slice(-1)) {
      for (const part of message.parts) {
        if (!isToolUIPart(part) || seen.has(part.toolCallId)) continue;
        seen.add(part.toolCallId);
        if (working && !firstRun) {
          window.dispatchEvent(new CustomEvent(SYNAPSE_EVENT, { detail: { tone: toolTone(getToolName(part)) } }));
        }
      }
    }
  }, [messages, working]);

  // Kolumna po prawej pokazuje kroki i źródła OSTATNIEJ odpowiedzi agenta (na żywo). Jej kopie pod odpowiedzią chowa CSS
  // na szerokim ekranie; starsze odpowiedzi zachowują własne kroki i źródła, więc nic nie staje się nieosiągalne.
  const lastAssistant = [...messages].reverse().find((message) => message.role === "assistant");
  const panelSteps = lastAssistant
    ? toolSteps(lastAssistant).map((tools) =>
        tools.map(({ name, count }) => `${TOOL_LABELS[name] ?? ""} ${toolDisplayName(name)}${count > 1 ? ` ×${count}` : ""}`),
      )
    : [];
  // Kroki w postaci surowej (nazwa, podpis, liczba wywołań) do grafu przebiegu w prawej kolumnie.
  const panelGraphSteps = lastAssistant
    ? toolSteps(lastAssistant).map((tools) => tools.map(({ name, count }) => ({ name, label: toolDisplayName(name), count })))
    : [];
  // Szczegóły kroków (np. zapytanie do bazy) i znacznik „w toku”; i-ty element opisuje i-ty krok z panelSteps (ten sam podział).
  const panelStepInfos = lastAssistant ? stepInfos(lastAssistant.parts) : [];
  const panelQueries = lastAssistant ? collectKnowledgeQueries(lastAssistant.parts) : [];
  const panelKnowledge = lastAssistant ? filterCitedSources(collectKnowledgeSources(lastAssistant.parts), answerTextOf(lastAssistant)) : [];
  const panelWeb = lastAssistant
    ? lastAssistant.parts.flatMap((part) => (part.type === "source-url" ? [{ id: part.sourceId, url: part.url, title: part.title }] : []))
    : [];

  // Barwa całego interfejsu zależy od tego, co robi agent (data-phase na <html>): myśli = plazma, narzędzie w toku = słońce,
  // chwilę po zakończeniu = jon (błysk „done”). Poza pracą i błyskiem atrybutu nie ma, więc interfejs ma swoją spokojną barwę.
  const toolRunning = working && lastAssistant ? hasRunningTool(lastAssistant.parts) : false;
  // Faza jest stanem Reacta (z niej bierze się pigułka w nagłówku), a atrybut na <html> to tylko jej odbicie dla CSS.
  const [phase, setPhase] = useState<AgentPhase | undefined>(undefined);
  const phaseWorkingRef = useRef(false);
  useEffect(() => {
    const running = phaseFor(working, toolRunning);
    if (running) {
      phaseWorkingRef.current = true;
      setPhase(running);
      return;
    }
    if (!phaseWorkingRef.current) return;
    phaseWorkingRef.current = false;
    setPhase("done");
    const timer = setTimeout(() => setPhase(undefined), DONE_GLOW_MS);
    return () => clearTimeout(timer);
  }, [working, toolRunning]);
  useEffect(() => {
    const root = document.documentElement;
    if (phase) root.dataset.phase = phase;
    return () => {
      delete root.dataset.phase;
    };
  }, [phase]);

  async function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // ten sam plik można wybrać ponownie
    if (!file) return;
    setPhotoError(null);
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setPhotoError("Dozwolone są tylko zdjęcia JPG, PNG lub WEBP.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setPhotoError("Zdjęcie jest za duże. Maksymalny rozmiar to 4 MB.");
      return;
    }
    try {
      const url = await toResizedDataUrl(file);
      setPhoto({ type: "file", mediaType: "image/jpeg", filename: file.name, url });
    } catch {
      setPhotoError("Nie udało się odczytać zdjęcia. Spróbuj inny plik.");
    }
  }

  async function handleExtractJson() {
    if (!photo || generatingRef.current) return;
    generatingRef.current = true; // ta sama blokada co przy generowaniu — jedno zlecenie naraz
    const sentPhoto = photo;
    setPhotoError(null);
    setIsExtracting(true);
    setPhoto(null);
    setMessages((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        role: "user",
        metadata: { kind: "image-request" },
        parts: [{ type: "text", text: "▤ Odczytaj dane (JSON)" }, sentPhoto],
      },
    ]);
    try {
      const response = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: sentPhoto.url, mediaType: sentPhoto.mediaType }),
      });
      const data = await response.json().catch(() => ({}));
      if (data.ok) addCost(data.cost);
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          metadata: data.ok
            ? { kind: "extracted-json", extracted: data.dokument, modelId: data.modelId, cost: data.cost }
            : { kind: "extracted-json" },
          parts: data.ok ? [] : [{ type: "text", text: data.message ?? "Nie udało się odczytać dokumentu." }],
        },
      ]);
    } catch {
      setPhotoError("Brak połączenia z serwerem. Spróbuj ponownie.");
    } finally {
      generatingRef.current = false;
      setIsExtracting(false);
    }
  }

  async function handleGenerateImage() {
    const prompt = input.trim();
    if (prompt === "" || generatingRef.current) return;
    generatingRef.current = true;
    setPhotoError(null);
    setIsGenerating(true);
    setInput("");
    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", metadata: { kind: "image-request" }, parts: [{ type: "text", text: `▣ ${prompt}` }] },
    ]);
    try {
      const response = await fetch("/api/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) addCost(data.cost);
      const parts: ChatMessage["parts"] = response.ok
        ? [{ type: "file", mediaType: data.mediaType, url: data.url }]
        : [{ type: "text", text: data.error ?? "Nie udało się wygenerować obrazu." }];
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          metadata: response.ok
            ? {
                kind: "generated-image",
                modelId: data.modelId,
                imageStyle: `${data.style} · ${data.aspectRatio}`,
                cost: data.cost,
              }
            : { kind: "generated-image" },
          parts,
        },
      ]);
    } catch {
      setPhotoError("Brak połączenia z serwerem. Spróbuj ponownie.");
    } finally {
      generatingRef.current = false;
      setIsGenerating(false);
    }
  }

  // Karta startowa wstawia polecenie do pola i ustawia w nim kursor — wysyła dopiero użytkownik.
  function pickStarter(prompt: string) {
    setInput(prompt);
    textInputRef.current?.focus();
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if ((input.trim() === "" && !photo) || backgroundRunning) return;
    sendMessage(
      { text: input.trim() || DEFAULT_PHOTO_QUESTION, files: photo ? [photo] : undefined },
      { body: { conversationId } },
    );
    setInput("");
    setPhoto(null);
  }

  // Stop musi dojść do serwera osobno: zerwanie połączenia nie przerywa już odpowiedzi, bo mogło oznaczać zmianę rozmowy.
  function handleStop() {
    fetch(`/api/conversations/${conversationId}/stop`, { method: "POST", keepalive: true }).catch(() => {});
    if (isAgentWorking) stop();
  }

  return (
    <main className="app app-b">
      <BootSequence lines={bootLines} />
      <div className="header">
        <div>
          <h1 className="title">Agent</h1>
          <div
            className="subtle"
            title={`Suma kosztów OpenRouter z tej przeglądarki za ${dailyCost.date}: $${dailyCost.costUsd.toFixed(6)}`}
          >
            Koszt dziś: ≈ {formatCost(dailyCost.costUsd)}
            {/* Wskaźnik energii: wizualizacja kosztu dnia względem ${ENERGY_REFERENCE_USD}, bez żadnego limitu. */}
            <span
              className="energy"
              role="img"
              aria-label={`Wskaźnik energii: ${energyPercent(dailyCost.costUsd)}% skali ${ENERGY_REFERENCE_USD} dolarów dziennie`}
            >
              <i style={{ width: `${energyPercent(dailyCost.costUsd)}%` }} />
            </span>
          </div>
          {phase && <PhasePill phase={phase} steps={panelSteps.length} durationMs={lastAssistant?.metadata?.durationMs} />}
        </div>
        <SiteNav current="chat" />
      </div>

      {/* Wersja B: przestrzeń robocza w trzech kolumnach (historia · scena · kroki i źródła). Na wąskim ekranie boczne kolumny są ukryte. */}
      <div className={`workspace${mode === "chat" ? "" : " workspace-no-panel"}`}>
        <ChatSidebar currentId={conversationId} refreshKey={answerTick} />
        <div className="stage">
      {/* Poziom 2 nawigacji: tryby pracy w tej stronie (segment) i osobna akcja „Nowa rozmowa”. Strony są w doku (SiteNav). */}
      <div className="tabs-bar">
        <div className="tabs" role="group" aria-label="Tryb pracy">
        <button type="button" onClick={() => setMode("chat")} disabled={mode === "chat"} className="btn" title="Rozmowa">
          <span className="sigil" aria-hidden="true">◈</span> Rozmowa
        </button>
        <button
          type="button"
          onClick={() => setMode("analysis")}
          disabled={mode === "analysis"}
          className="btn"
          title="Analiza wiadomości"
        >
          <span className="sigil" aria-hidden="true">⌖</span> Analiza wiadomości
        </button>
        <button type="button" onClick={() => setMode("travel")} disabled={mode === "travel"} className="btn" title="Asystent podróży">
          <span className="sigil" aria-hidden="true">△</span> Podróż
        </button>
        </div>
        <NewConversationButton className="btn" />
      </div>

      <div style={{ display: mode === "travel" ? "block" : "none" }}>
        <TravelAssistant defaultDate={travelDate} />
        <Link href="/dashboard" className="subtle">Otwórz asystenta podróży na osobnej stronie ↗</Link>
      </div>

      {/* Ukrywamy zamiast odmontowywać — przełączenie trybu nie kasuje rozmowy ani wyniku analizy. */}
      <div style={{ display: mode === "analysis" ? "block" : "none" }}>
        <Analysis />
      </div>

      <div style={{ display: mode === "chat" ? "block" : "none" }}>
        {loadFailed && (
          <p className="error" style={{ marginBottom: 12 }}>
            Nie udało się wczytać zapisanej rozmowy — brak połączenia z bazą. Sprawdź internet i odśwież stronę. Do tego czasu
            nowe wiadomości mogą się nie zapisać.
          </p>
        )}
        {/* Opakowanie okna rozmowy: mapa rozmowy leży na jego prawej krawędzi (poza przewijaną treścią, więc się nie przewija). */}
        <div className="chat-wrap">
        <div
          ref={chatBoxRef}
          className="panel chat-box"
          onScroll={(e) => applyScrollState(e.currentTarget)}
        >
          {/* Powitanie wyśrodkowane w pustym oknie nowej rozmowy; znika po pierwszej wiadomości. Nie jest zapisywane
              ani wysyłane do modelu. */}
          {messages.length === 0 && (
            <div className="empty-state">
              {onboarding ? (
                <OnboardingCard steps={onboarding.steps} name={profileName} initial={onboarding.answers} />
              ) : (
                <p className="empty">{greetingText(profileName)}</p>
              )}
              <StarterCards onPick={pickStarter} disabled={isBusy} />
            </div>
          )}
          {messages.map((message, index) => {
            const hasText = message.parts.some((part) => part.type === "text" && part.text.trim() !== "");
            const isLast = index === messages.length - 1;
            const sources = message.parts.filter((part) => part.type === "source-url");
            const answerText = message.parts.map((part) => (part.type === "text" ? part.text : "")).join("\n");
            const knowledgeSources =
              message.role === "assistant" ? filterCitedSources(collectKnowledgeSources(message.parts), answerText) : [];
            const fetchedAt = message.metadata?.fetchedAt;
            const files = message.parts.filter((part) => part.type === "file");
            // ID modelu pokazujemy przy obrazach i przy odpowiedziach na wiadomość ze zdjęciem.
            const previous = messages[index - 1];
            const answersPhoto = previous?.role === "user" && previous.parts.some((part) => part.type === "file");
            const extracted = message.metadata?.extracted;
            const steps = toolSteps(message);
            const stopReason = message.metadata?.stopReason;
            const usedTools = steps.flat();
            const toolCalls = usedTools.reduce((sum, tool) => sum + tool.count, 0);
            const checkedNames = usedTools.map(({ name }) => toolDisplayName(name)).join(", ");
            const showModelId =
              message.role === "assistant" &&
              message.metadata?.modelId &&
              (message.metadata.kind === "generated-image" || message.metadata.kind === "extracted-json" || answersPhoto);
            return (
              <div
                key={message.id}
                className={`msg ${message.role === "user" ? "msg-user" : "msg-ai"}${message.id === lastAssistant?.id ? " msg-panelled" : ""}`}
                data-live={message.id === lastAssistant?.id && isAgentWorking ? "true" : undefined}
                data-message-id={message.id}
              >
                {steps.length > 0 && (
                  <div className="msg-steps" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4, marginBottom: 4 }}>
                    {steps.map((tools, step) => (
                      <span key={step} style={{ display: "contents" }}>
                        {step > 0 && <span className="msg-meta">→</span>}
                        <span className="tool-chip">
                          {step + 1}.{" "}
                          {tools
                            .map(({ name, count }) => `${TOOL_LABELS[name] ?? ""} ${toolDisplayName(name)}${count > 1 ? ` ×${count}` : ""}`)
                            .join(" + ")}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
                {/* Znacznik mówcy w stylu systemu (USER / AGENT); spacja po nim dla czytników ekranu i kopiowania tekstu. */}
                <strong className="speaker">{message.role === "user" ? "User" : "Agent"}</strong>{" "}
                {message.parts.map((part, i) =>
                  part.type !== "text" ? null : message.role === "assistant" ? (
                    // Dekodowanie tylko na czole ostatniego fragmentu tekstu odpowiedzi, która właśnie się pisze.
                    <AnswerText
                      key={i}
                      text={part.text}
                      live={status === "streaming" && message.id === lastAssistant?.id && i === message.parts.findLastIndex((p) => p.type === "text")}
                    />
                  ) : (
                    <span key={i}>{part.text}</span>
                  ),
                )}
                {stopReason && hasText && (
                  <div className="warn" style={{ fontSize: 12, marginTop: 4 }}>
                    △ {stopMessage(stopReason, message.metadata?.steps ?? 0)} — powyżej to, co udało się ustalić.
                  </div>
                )}
                {message.metadata?.stoppedByUser && (
                  <div className="warn" style={{ fontSize: 12, marginTop: 4 }}>
                    ■ Przerwane przez użytkownika
                    {!hasText && steps.length > 0 &&
                      ` — zdążyłem sprawdzić: ${checkedNames}.`}
                  </div>
                )}
                {files.map((file, i) => (
                  <div key={`file-${i}`} style={{ marginTop: 4 }}>
                    <button
                      type="button"
                      aria-label="Powiększ obraz"
                      style={thumbButton}
                      onClick={() =>
                        setZoomed({
                          url: file.url,
                          downloadName:
                            message.metadata?.kind === "generated-image"
                              ? `studio-nova-obraz.${EXTENSIONS[file.mediaType] ?? "png"}`
                              : (file.filename ?? `zdjecie.${EXTENSIONS[file.mediaType] ?? "jpg"}`),
                          caption: message.metadata?.imageStyle
                            ? `styl: ${message.metadata.imageStyle} · model: ${message.metadata.modelId ?? "?"}`
                            : file.filename,
                        })
                      }
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- data URL, next/image tu nie pomoże */}
                      <img
                        src={file.url}
                        alt={file.filename ?? "obraz"}
                        style={
                          message.metadata?.kind === "generated-image"
                            ? // Wygenerowane obrazy zawsze jako kwadrat, nawet gdy model odda inny kształt.
                              { width: 260, aspectRatio: "1 / 1", objectFit: "cover", borderRadius: 6, display: "block" }
                            : { maxWidth: message.role === "user" ? 120 : 260, borderRadius: 6, display: "block" }
                        }
                      />
                    </button>
                    {message.metadata?.kind === "generated-image" && (
                      <a
                        href={file.url}
                        download={`studio-nova-obraz.${EXTENSIONS[file.mediaType] ?? "png"}`}
                        style={{ display: "inline-block", marginTop: 4, fontSize: 13 }}
                      >
                        ↓ Pobierz
                      </a>
                    )}
                  </div>
                ))}
                {message.parts.map((part, i) => {
                  if (part.type !== "tool-generujObraz") return null;
                  if (part.state === "input-streaming" || part.state === "input-available") {
                    return <div key={`gen-${i}`} className="status">Generuję obraz… (chwilę to trwa, ale warto)</div>;
                  }
                  if (part.state === "output-error") {
                    return <div key={`gen-${i}`} className="error">Pędzel się złamał. Obrazu nie będzie.</div>;
                  }
                  const output = part.output as GeneratedImageOutput | undefined;
                  if (part.state !== "output-available" || !output?.url) return null;
                  return (
                    <div key={`gen-${i}`} style={{ marginTop: 4, whiteSpace: "normal" }}>
                      <button
                        type="button"
                        aria-label="Powiększ obraz"
                        style={thumbButton}
                        onClick={() =>
                          setZoomed({
                            url: output.url!,
                            downloadName: `studio-nova-obraz.${EXTENSIONS[output.mediaType] ?? "png"}`,
                            caption: `styl: ${output.style} · model: ${output.modelId}`,
                          })
                        }
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- data URL z narzędzia */}
                        <img
                          src={output.url}
                          alt="wygenerowany obraz"
                          style={{ width: 260, aspectRatio: "1 / 1", objectFit: "cover", borderRadius: 6, display: "block" }}
                        />
                      </button>
                      <a
                        href={output.url}
                        download={`studio-nova-obraz.${EXTENSIONS[output.mediaType] ?? "png"}`}
                        style={{ display: "inline-block", marginTop: 4, fontSize: 13 }}
                      >
                        ↓ Pobierz
                      </a>
                      <div className="msg-meta">
                        styl: {output.style} · model: {output.modelId}
                      </div>
                    </div>
                  );
                })}
                {extracted && (
                  <div style={{ marginTop: 4, whiteSpace: "normal" }}>
                    <div style={{ fontSize: 13 }}>
                      ▤ <strong>{extracted.typ}</strong> · pewność: {extracted.pewnosc}
                    </div>
                    <pre className="json">
                      {JSON.stringify(extracted, null, 2)}
                    </pre>
                    <button
                      type="button"
                      onClick={() => downloadJson(extracted, extracted.typ)}
                      className="btn btn-small"
                      title="Pobierz JSON"
                    >
                      ↓ Zabierz JSON do domu
                    </button>
                  </div>
                )}
                {message.role === "assistant" && !hasText && files.length === 0 && !extracted &&
                  !message.metadata?.stoppedByUser &&
                  !message.parts.some((part) => part.type === "tool-generujObraz") && (
                  <span className="status">
                    {/* Trwa odpowiedź = model jeszcze używa narzędzi; skończona bez tekstu = zabezpieczenie. */}
                    {isLast && isBusy
                      ? "Korzystam z narzędzi, to może chwilę potrwać…"
                      : stopReason
                        ? `${stopMessage(stopReason, message.metadata?.steps ?? 0)}. Udało się sprawdzić: ${
                            checkedNames || "nic"
                          }. Podziel zadanie na mniejsze pytania.`
                        : isLast && error
                          ? "Odpowiedź przerwana — powód pod rozmową."
                          : "Nie udało się przygotować odpowiedzi. Spróbuj zadać krótsze pytanie."}
                  </span>
                )}
                {showModelId && (
                  <div className="msg-meta">
                    {message.metadata?.imageStyle && <>styl: {message.metadata.imageStyle} · </>}
                    model: {message.metadata?.modelId}
                  </div>
                )}
                {message.role === "assistant" && message.metadata?.durationMs !== undefined && (
                  <div className="msg-meta">
                    {formatRunStats(message.metadata.steps ?? 0, toolCalls, message.metadata.durationMs)}
                  </div>
                )}
                {message.role === "assistant" && message.metadata?.cost && message.metadata.cost.tokens > 0 && (
                  <CostLine cost={message.metadata.cost} />
                )}
                <KnowledgeSources sources={knowledgeSources} />
                {sources.length > 0 && (
                  <div className="msg-websources" style={{ marginTop: 6, fontSize: 13, whiteSpace: "normal" }}>
                    <strong>Źródła</strong>
                    <ul style={{ margin: "4px 0", paddingLeft: 20 }}>
                      {sources.map((source) => (
                        <li key={source.sourceId}>
                          <a href={source.url} target="_blank" rel="noopener noreferrer">
                            {source.title ?? new URL(source.url).hostname}
                          </a>
                        </li>
                      ))}
                    </ul>
                    {fetchedAt && (
                      <span className="msg-meta">
                        pobrano: {new Date(fetchedAt).toLocaleString("pl-PL")}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {status === "submitted" && <p className="status">Agent myśli…</p>}
          {backgroundRunning && (
            <p className="status">Agent pracuje w tle nad tą rozmową. Odpowiedź pojawi się tutaj sama, możesz też wejść w inną rozmowę.</p>
          )}
          {isGenerating && <p className="status">Mieszam farby, maluję…</p>}
          {isExtracting && <p className="status">Odczytuję dane z dokumentu…</p>}
          {/* Odstęp na końcu listy (wysokość ustawia efekt przewijania): pozwala przypiąć pytanie u góry, gdy odpowiedź jest jeszcze krótka. */}
          <div ref={spacerRef} className="chat-spacer" aria-hidden="true" />
          {moreBelow && (
            <div className="chat-more">
              <button type="button" className="btn btn-ghost btn-small" onClick={scrollToLatest}>
                ↓ Najnowsze
              </button>
            </div>
          )}
        </div>
        <ChatMap boxRef={chatBoxRef} spacerRef={spacerRef} messages={messages} />
        </div>

        {error && (
          <p className="error" style={{ marginBottom: 12 }}>Coś poszło nie tak: {error.message}</p>
        )}
        {photoError && <p className="error" style={{ marginBottom: 12 }}>{photoError}</p>}

        {photo && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- podgląd z data URL */}
            <img src={photo.url} alt={photo.filename ?? "zdjęcie"} style={{ height: 48, borderRadius: 4 }} />
            <span style={{ fontSize: 13 }}>{photo.filename}</span>
            <button
              type="button"
              onClick={() => setPhoto(null)}
              aria-label="Usuń zdjęcie"
              title="Usuń zdjęcie"
              disabled={isBusy}
              className="btn btn-ghost btn-small"
            >
              ✕
            </button>
            <button
              type="button"
              onClick={handleExtractJson}
              disabled={isBusy}
              className="btn btn-small"
              title="Odczytaj dane z dokumentu (JSON)"
              style={{ marginLeft: "auto" }}
            >
              {isExtracting ? "Odczytuję…" : "Odczytaj dane (JSON)"}
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="composer">
          <input
            ref={textInputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Napisz wiadomość albo opisz obraz do wygenerowania…"
            className="input"
          />
          <input
            ref={fileInputRef}
            type="file"
            accept={ALLOWED_IMAGE_TYPES.join(",")}
            onChange={handlePhotoChange}
            style={{ display: "none" }}
          />
          {/* Jeden mały przycisk „+” zamiast dwóch: wybór między dodaniem zdjęcia a wygenerowaniem obrazu z opisu w polu. */}
          <RowMenu
            label="Dodaj zdjęcie albo wygeneruj obraz"
            title="Dodaj zdjęcie albo wygeneruj obraz"
            icon="+"
            up
            disabled={isBusy}
            items={[
              { label: "Dodaj zdjęcie", title: "Dodaj zdjęcie dokumentu lub fotografii", onSelect: () => fileInputRef.current?.click() },
              {
                label: "Wygeneruj obraz",
                onSelect: handleGenerateImage,
                disabled: input.trim() === "" || input.trim().length > MAX_IMAGE_PROMPT_LENGTH || photo !== null,
                title:
                  input.trim() === ""
                    ? "Najpierw wpisz opis obrazu w polu wiadomości"
                    : input.trim().length > MAX_IMAGE_PROMPT_LENGTH
                      ? `Opis jest za długi (maksymalnie ${MAX_IMAGE_PROMPT_LENGTH} znaków)`
                      : photo !== null
                        ? "Usuń dodane zdjęcie, żeby wygenerować obraz"
                        : `Wygeneruj obraz z opisu w polu (do ${MAX_IMAGE_PROMPT_LENGTH} znaków)`,
              },
            ]}
          />
          {(isAgentWorking || backgroundRunning) && (
            <button type="button" onClick={handleStop} className="btn btn-stop" title="Przerwij pracę agenta">
              ■ Stop
            </button>
          )}
          <button
            type="submit"
            disabled={isBusy || (input.trim() === "" && !photo)}
            className="btn"
            title="Wyślij wiadomość"
            style={{ marginLeft: isAgentWorking || backgroundRunning ? undefined : "auto" }}
          >
            {isBusy ? "Pracuję…" : "Wyślij"}
          </button>
        </form>

        {/* Etykieta i chipsy w jednym wierszu, żeby nie zabierać wysokości oknu rozmowy. */}
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 6, fontSize: 13 }}>
          <span className="subtle">Pomysły na obraz (kliknij, żeby wstawić opis):</span>
          {IMAGE_PROMPT_SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => setInput(suggestion)}
              disabled={isBusy}
              title={suggestion}
              className="chip"
            >
              {suggestion.split(":")[0]}
            </button>
          ))}
          <PaletteHint />
        </div>
      </div>
        </div>
        {mode === "chat" && (
          <AnswerPanel
            steps={panelSteps}
            graphSteps={panelGraphSteps}
            answering={working}
            stepInfos={panelStepInfos}
            queries={panelQueries}
            knowledgeSources={panelKnowledge}
            webSources={panelWeb}
            fetchedAt={lastAssistant?.metadata?.fetchedAt}
          />
        )}
      </div>
      <ImageLightbox image={zoomed} onClose={closeZoom} />
    </main>
  );
}
