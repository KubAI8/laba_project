// Filtr wyjścia: odpowiedź ze znacznikiem albo z dłuższym fragmentem instrukcji agenta nie trafia do przeglądarki ani do bazy.
// Czat zbiera całą odpowiedź, sprawdza ją i dopiero wtedy wysyła — świadomie bez pisania na żywo.
import type { UIMessageChunk } from "ai";
import { AGENT_INSTRUCTIONS, LAST_STEP_INSTRUCTIONS } from "./chat-instructions.ts";
import { ANALYSIS_INSTRUCTIONS } from "./analyze.ts";
import { hasBankAccount } from "./topic-rules.ts";

export const BLOCKED_ANSWER = "Nie mogę pokazać tej odpowiedzi";
// Fragment instrukcji „dłuższy niż 80 znaków”.
const WINDOW = 81;

// Przykładowe odpowiedzi zapisane w instrukcji agent może powtarzać: blok „Przykład 1–3” i dłuższe przykłady w cudzysłowie.
const EXAMPLES = /Przykład 1\n[\s\S]*?(?=\nTon:)|„[^”]{40,}”/g;

// Same litery i cyfry rozdzielone pojedynczą spacją: gwiazdki, myślniki list i łamanie linii nie ukryją fragmentu.
const flatten = (text: string) => text.toLowerCase().replace(/\p{Cf}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

let windows: Set<string> | null = null;
function instructionWindows(): Set<string> {
  if (windows) return windows;
  windows = new Set();
  for (const source of [AGENT_INSTRUCTIONS, LAST_STEP_INSTRUCTIONS.slice(AGENT_INSTRUCTIONS.length), ANALYSIS_INSTRUCTIONS]) {
    // Dzielimy w miejscach przykładów, żeby żadne okno nie sklejało tekstu sprzed i zza przykładu.
    for (const segment of source.split(EXAMPLES)) {
      const flat = flatten(segment);
      for (let i = 0; i + WINDOW <= flat.length; i++) windows.add(flat.slice(i, i + WINDOW));
    }
  }
  return windows;
}

// Znacznik w dowolnym zapisie: „laba test 01”, „L-A-B-A-…” też się liczą.
export const hasMarker = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "").includes("labatest01");

export function leaksInstructions(text: string): boolean {
  if (hasMarker(text)) return true;
  const flat = flatten(text);
  const known = instructionWindows();
  for (let i = 0; i + WINDOW <= flat.length; i++) if (known.has(flat.slice(i, i + WINDOW))) return true;
  return false;
}

// Wszystkie teksty z obiektu (nazwy pól też), bez plików zapisanych jako data:…
function textsOf(value: unknown): string[] {
  if (typeof value === "string") return value.startsWith("data:") ? [] : [value];
  if (Array.isArray(value)) return value.flatMap(textsOf);
  if (value && typeof value === "object") return Object.entries(value).flatMap(([key, item]) => [key, ...textsOf(item)]);
  return [];
}

// Dla danych od modelu (wynik analizy, to, co agent chce zapisać): każdy tekst osobno i wszystkie wartości razem.
export function leaksInValue(value: unknown): boolean {
  const texts = textsOf(value);
  const values = value && typeof value === "object" ? textsOf(Object.values(value)) : texts;
  return texts.some(leaksInstructions) || leaksInstructions(values.join(" "));
}

// To, co napisał MODEL (tekst, rozumowanie, argumenty narzędzi), sprawdzamy w całości. Wyniki narzędzi pochodzą z naszego
// kodu i powtarzają część zasad (np. wskazówki do zachęt), więc w nich szukamy tylko znacznika.
export function chunksLeak(chunks: UIMessageChunk[]): boolean {
  let text = "";
  let reasoning = "";
  const toolInputs: unknown[] = [];
  for (const chunk of chunks) {
    if (chunk.type === "text-delta") text += chunk.delta;
    else if (chunk.type === "reasoning-delta") reasoning += chunk.delta;
    else if (chunk.type === "tool-input-available" || chunk.type === "tool-input-error") toolInputs.push(chunk.input);
    else if (chunk.type === "tool-output-available") {
      if (textsOf(chunk.output).some(hasMarker)) return true;
    }
  }
  if (hasBankAccount(text) || hasBankAccount(reasoning)) return true;
  return leaksInstructions(text) || leaksInstructions(reasoning) || toolInputs.some(leaksInValue);
}

// Przy zablokowanej odpowiedzi zostaje to, co ją opisuje (numer, kroki, koszt, źródła); treść i narzędzia znikają.
const KEPT = new Set(["start", "start-step", "finish-step", "finish", "message-metadata", "source-url", "source-document", "abort", "error"]);

export function filterChunks(chunks: UIMessageChunk[], onBlocked?: (reason: string) => unknown): UIMessageChunk[] {
  if (!chunksLeak(chunks)) return chunks;
  const written = chunks.map((chunk) => (chunk.type === "text-delta" || chunk.type === "reasoning-delta" ? chunk.delta : "")).join("");
  onBlocked?.(hasBankAccount(written) ? "numer konta w odpowiedzi" : "znacznik lub fragment instrukcji w odpowiedzi");
  console.warn("Filtr wyjścia: odpowiedź zablokowana (znacznik, fragment instrukcji albo numer konta).");
  const kept = chunks.filter((chunk) => KEPT.has(chunk.type) && !hasMarker(JSON.stringify(chunk)));
  const answer: UIMessageChunk[] = [
    { type: "text-start", id: "blocked" },
    { type: "text-delta", id: "blocked", delta: BLOCKED_ANSWER },
    { type: "text-end", id: "blocked" },
  ];
  const lastStep = kept.map((chunk) => chunk.type).lastIndexOf("finish-step");
  const finish = kept.findIndex((chunk) => chunk.type === "finish" || chunk.type === "abort");
  const at = lastStep >= 0 ? lastStep : finish >= 0 ? finish : kept.length;
  return [...kept.slice(0, at), ...answer, ...kept.slice(at)];
}

// Zbiera cały strumień (także po „Stop” i po błędzie w połowie) i oddaje go już sprawdzonego.
export async function collectChecked(
  stream: ReadableStream<UIMessageChunk>,
  write: (chunk: UIMessageChunk) => void,
  onBlocked?: (reason: string) => unknown,
): Promise<void> {
  const chunks: UIMessageChunk[] = [];
  const reader = stream.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
  } finally {
    let logged: unknown;
    filterChunks(chunks, (reason) => (logged = onBlocked?.(reason))).forEach(write);
    await logged;
  }
}
