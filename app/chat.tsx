"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type FileUIPart, type UIMessage } from "ai";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Analysis from "./analysis";
import ImageLightbox, { type ZoomedImage } from "./image-lightbox";
import { toolCallSequence } from "../lib/tool-labels";
import { formatCost, formatTokens, type Cost } from "../lib/cost-format";
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES, MAX_IMAGE_PROMPT_LENGTH } from "../lib/images";

type ChatMetadata = {
  fetchedAt?: number;
  steps?: number;
  stepLimitReached?: boolean;
  // Koszt odpowiedzi z OpenRouter (USD) + kurs NBP do pokazania w złotówkach.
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

// Podpowiedzi to same tematy z świata Studio Nova — styl (acid, 1:1) dokłada serwer.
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
      style={{ fontSize: 11, color: "#888", marginTop: 2 }}
      title={`Koszt OpenRouter: $${cost.costUsd.toFixed(6)}${cost.usdPln ? ` · kurs NBP USD ${cost.usdPln}` : ""}`}
    >
      ≈ {formatCost(cost.costUsd, cost.usdPln)} · {formatTokens(cost.tokens)}
    </div>
  );
}

const EXTENSIONS: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

// Miniatura jako przycisk: klik powiększa obraz w czacie zamiast otwierać nową kartę.
const thumbButton = { padding: 0, border: "none", background: "none", cursor: "zoom-in", display: "block" } as const;

// Same emoji; nazwa narzędzia trafia do podpowiedzi (title). Nieznane pokazujemy pod surową nazwą.
const TOOL_LABELS: Record<string, string> = {
  web_search: "🔎",
  aktualnyCzas: "🕒",
  dataZaDni: "📅",
  kursyWalut: "💱",
  policzCene: "🧮",
  generujObraz: "🎨",
};


export default function Chat() {
  const [mode, setMode] = useState<"chat" | "analysis">("chat");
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
  // Stan Reacta zmienia się dopiero po renderze — ref blokuje szybkie podwójne kliknięcie od razu.
  const generatingRef = useRef(false);
  const { messages, sendMessage, setMessages, status, error } = useChat<ChatMessage>({
    transport,
    onFinish: ({ message }) => addCost(message.metadata?.cost),
  });

  const isBusy = status === "submitted" || status === "streaming" || isGenerating || isExtracting;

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
        parts: [{ type: "text", text: "📄 Odczytaj dane (JSON)" }, sentPhoto],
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
      { id: crypto.randomUUID(), role: "user", metadata: { kind: "image-request" }, parts: [{ type: "text", text: `🎨 ${prompt}` }] },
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

  async function handleLogout() {
    await fetch("/api/logout", { method: "POST" });
    window.location.reload();
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (input.trim() === "" && !photo) return;
    sendMessage({ text: input.trim() || DEFAULT_PHOTO_QUESTION, files: photo ? [photo] : undefined });
    setInput("");
    setPhoto(null);
  }

  return (
    <main style={{ maxWidth: 600, margin: "40px auto", padding: "0 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h1 style={{ marginBottom: 0 }}>Agencyja</h1>
          <div
            style={{ fontSize: 12, color: "#888" }}
            title={`Suma kosztów OpenRouter z tej przeglądarki za ${dailyCost.date}: $${dailyCost.costUsd.toFixed(6)}`}
          >
            Dziś: ≈ {formatCost(dailyCost.costUsd, dailyCost.usdPln)}
          </div>
        </div>
        <button type="button" onClick={handleLogout} style={{ padding: "6px 12px" }}>
          Mam dosc...
        </button>
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <button type="button" onClick={() => setMode("chat")} disabled={mode === "chat"}>
          Czat
        </button>
        <button type="button" onClick={() => setMode("analysis")} disabled={mode === "analysis"}>
          Analiza wiadomości
        </button>
      </div>

      {/* Ukrywamy zamiast odmontowywać — przełączenie trybu nie kasuje rozmowy ani wyniku analizy. */}
      <div style={{ display: mode === "analysis" ? "block" : "none" }}>
        <Analysis />
      </div>

      <div style={{ display: mode === "chat" ? "block" : "none" }}>
        <div
          style={{
            border: "1px solid #ccc",
            borderRadius: 8,
            height: 300,
            padding: 12,
            marginBottom: 12,
            overflowY: "auto",
          }}
        >
          {messages.map((message, index) => {
            const hasText = message.parts.some((part) => part.type === "text" && part.text.trim() !== "");
            const isLast = index === messages.length - 1;
            const sources = message.parts.filter((part) => part.type === "source-url");
            const fetchedAt = message.metadata?.fetchedAt;
            const files = message.parts.filter((part) => part.type === "file");
            // ID modelu pokazujemy przy obrazach i przy odpowiedziach na wiadomość ze zdjęciem.
            const previous = messages[index - 1];
            const answersPhoto = previous?.role === "user" && previous.parts.some((part) => part.type === "file");
            const extracted = message.metadata?.extracted;
            const toolSequence = toolCallSequence(message);
            const stepLimitReached = message.metadata?.stepLimitReached === true;
            const showModelId =
              message.role === "assistant" &&
              message.metadata?.modelId &&
              (message.metadata.kind === "generated-image" || message.metadata.kind === "extracted-json" || answersPhoto);
            return (
              <div key={message.id} style={{ marginBottom: 8, whiteSpace: "pre-wrap" }}>
                {toolSequence.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4, marginBottom: 4 }}>
                    {toolSequence.map((name, step) => (
                      <span key={`${name}-${step}`} style={{ display: "contents" }}>
                        {step > 0 && <span style={{ color: "#aab", fontSize: 11 }}>→</span>}
                        <span
                          title={`${step + 1}. ${name}`}
                          aria-label={`${step + 1}. ${name}`}
                          style={{
                            fontSize: 12,
                            padding: "2px 8px",
                            borderRadius: 12,
                            background: "#eef2f7",
                            color: "#334",
                          }}
                        >
                          {TOOL_LABELS[name] ?? name}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
                <strong>{message.role === "user" ? "Ty: " : "AI: "}</strong>
                {message.parts.map((part, i) =>
                  part.type === "text" ? <span key={i}>{part.text}</span> : null,
                )}
                {stepLimitReached && hasText && (
                  <div style={{ fontSize: 12, color: "#9a6700", marginTop: 4 }}>
                    ⚠ Przerwałem po {message.metadata?.steps} krokach — odpowiedź może być niepełna.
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
                        ⬇ Pobierz
                      </a>
                    )}
                  </div>
                ))}
                {message.parts.map((part, i) => {
                  if (part.type !== "tool-generujObraz") return null;
                  if (part.state === "input-streaming" || part.state === "input-available") {
                    return <div key={`gen-${i}`} style={{ color: "#888" }}>Generuję obraz…</div>;
                  }
                  if (part.state === "output-error") {
                    return <div key={`gen-${i}`} style={{ color: "#b00020" }}>Nie udało się wygenerować obrazu.</div>;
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
                        ⬇ Pobierz
                      </a>
                      <div style={{ fontSize: 11, color: "#888" }}>
                        styl: {output.style} · model: {output.modelId}
                      </div>
                    </div>
                  );
                })}
                {extracted && (
                  <div style={{ marginTop: 4, whiteSpace: "normal" }}>
                    <div style={{ fontSize: 13 }}>
                      📄 <strong>{extracted.typ}</strong> · pewność: {extracted.pewnosc}
                    </div>
                    <pre
                      style={{
                        fontSize: 11,
                        background: "#f6f7fb",
                        padding: 8,
                        borderRadius: 6,
                        maxHeight: 180,
                        overflow: "auto",
                        margin: "4px 0",
                      }}
                    >
                      {JSON.stringify(extracted, null, 2)}
                    </pre>
                    <button type="button" onClick={() => downloadJson(extracted, extracted.typ)} style={{ fontSize: 13 }}>
                      ⬇ Pobierz JSON
                    </button>
                  </div>
                )}
                {message.role === "assistant" && !hasText && files.length === 0 && !extracted &&
                  !message.parts.some((part) => part.type === "tool-generujObraz") && (
                  <span style={{ color: "#888" }}>
                    {/* Trwa odpowiedź = model jeszcze używa narzędzi; skończona bez tekstu = zabezpieczenie. */}
                    {isLast && isBusy
                      ? "Korzystam z narzędzi, to może chwilę potrwać…"
                      : stepLimitReached
                        ? `Przerwałem po ${message.metadata?.steps} krokach. Podziel zadanie na mniejsze pytania.`
                        : "Nie udało się przygotować odpowiedzi. Spróbuj zadać krótsze pytanie."}
                  </span>
                )}
                {showModelId && (
                  <div style={{ fontSize: 11, color: "#888", marginTop: 2 }}>
                    {message.metadata?.imageStyle && <>styl: {message.metadata.imageStyle} · </>}
                    model: {message.metadata?.modelId}
                  </div>
                )}
                {message.role === "assistant" && message.metadata?.cost && message.metadata.cost.tokens > 0 && (
                  <CostLine cost={message.metadata.cost} />
                )}
                {sources.length > 0 && (
                  <div style={{ marginTop: 6, fontSize: 13, whiteSpace: "normal" }}>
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
                      <span style={{ color: "#888" }}>
                        pobrano: {new Date(fetchedAt).toLocaleString("pl-PL")}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {status === "submitted" && <p style={{ color: "#888" }}>Czekam na odpowiedź…</p>}
          {isGenerating && <p style={{ color: "#888" }}>Generuję obraz…</p>}
          {isExtracting && <p style={{ color: "#888" }}>Odczytuję dane z dokumentu…</p>}
        </div>

        {error && (
          <p style={{ color: "#b00020", marginBottom: 12 }}>Błąd: {error.message}</p>
        )}
        {photoError && <p style={{ color: "#b00020", marginBottom: 12 }}>{photoError}</p>}

        {photo && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- podgląd z data URL */}
            <img src={photo.url} alt={photo.filename ?? "zdjęcie"} style={{ height: 48, borderRadius: 4 }} />
            <span style={{ fontSize: 13 }}>{photo.filename}</span>
            <button type="button" onClick={() => setPhoto(null)} aria-label="Usuń zdjęcie" disabled={isBusy}>
              ✕
            </button>
            <button type="button" onClick={handleExtractJson} disabled={isBusy} style={{ marginLeft: "auto" }}>
              {isExtracting ? "Odczytuję…" : "Odczytaj dane (JSON)"}
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", gap: 8 }}>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Prosze nic nie pisz, bo mi sie nie chce odpowiadac..."
            style={{ flex: 1, padding: 8 }}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept={ALLOWED_IMAGE_TYPES.join(",")}
            onChange={handlePhotoChange}
            style={{ display: "none" }}
          />
          <button type="button" onClick={() => fileInputRef.current?.click()} disabled={isBusy}>
            Dodaj zdjęcie
          </button>
          <button
            type="button"
            onClick={handleGenerateImage}
            disabled={isBusy || input.trim() === "" || input.trim().length > MAX_IMAGE_PROMPT_LENGTH || photo !== null}
            title={`Opis obrazu: do ${MAX_IMAGE_PROMPT_LENGTH} znaków`}
          >
            {isGenerating ? "Generuję obraz…" : "Wygeneruj obraz"}
          </button>
          <button
            type="submit"
            disabled={isBusy || (input.trim() === "" && !photo)}
            style={{ padding: "8px 16px" }}
          >
            {isBusy ? "I po co ci to bylo…?" : "Ehh, jak musisz…"}
          </button>
        </form>

        <div style={{ marginTop: 8, fontSize: 13 }}>
          <span style={{ color: "#888" }}>Pomysły na obraz (kliknij, żeby wstawić opis):</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
            {IMAGE_PROMPT_SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => setInput(suggestion)}
                disabled={isBusy}
                title={suggestion}
                style={{ fontSize: 12, padding: "4px 10px", borderRadius: 12, border: "1px solid #ccd", background: "#f6f7fb" }}
              >
                {suggestion.split(":")[0]}
              </button>
            ))}
          </div>
        </div>
      </div>
      <ImageLightbox image={zoomed} onClose={closeZoom} />
    </main>
  );
}
