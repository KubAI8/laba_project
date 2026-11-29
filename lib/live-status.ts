// Żywy pasek stanu agenta (NEXUS 2100): co agent robi TERAZ — nazwa narzędzia i, gdy da się, szczegół z jego wejścia
// (np. zapytanie do bazy wiedzy). Dane pochodzą z części wiadomości, więc podczas układania wejścia przez model szczegół
// „wpisuje się” na żywo. Czyste funkcje — komponent w app/chat.tsx tylko je wyświetla.
import { getToolName, isToolUIPart, type UIMessage } from "ai";
import { isRunningState } from "./agent-phase.ts";

export type LiveStatus = { tool: string; detail: string | null };

const MAX_DETAIL = 60;

const clip = (text: string): string => {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > MAX_DETAIL ? `${flat.slice(0, MAX_DETAIL - 1).trimEnd()}…` : flat;
};

// Wejście bywa niepełne (model dopiero je układa) albo puste — czytamy ostrożnie.
const field = (input: unknown, key: string): unknown => (input && typeof input === "object" ? (input as Record<string, unknown>)[key] : undefined);
const text = (input: unknown, key: string): string | null => {
  const value = field(input, key);
  return typeof value === "string" && value.trim() !== "" ? clip(value) : null;
};

// Szczegóły tylko dla narzędzi, w których jedno pole dobrze mówi, o co chodzi; reszta pokazuje samą nazwę.
const DETAILS: Record<string, (input: unknown) => string | null> = {
  searchKnowledge: (input) => text(input, "pytanie") && `„${text(input, "pytanie")}”`,
  zacheta: (input) => text(input, "temat") && `„${text(input, "temat")}”`,
  generujObraz: (input) => text(input, "temat") && `„${text(input, "temat")}”`,
  wikipedia: (input) => text(input, "haslo"),
  pogoda: (input) => text(input, "miasto"),
  policzCene: (input) => {
    const quantity = field(input, "ilosc");
    return typeof quantity === "number" ? `${quantity} szt.` : null;
  },
};

// ---- Przytrzymanie: narzędzia kończą się w ułamku sekundy, więc surowy stan migałby i nie dało się go przeczytać ----
// Każdy stan jest widoczny co najmniej MIN_SHOW_MS, a po zakończeniu narzędzia zostaje jeszcze DONE_LINGER_MS (ze znaczkiem ✓).
// Gdy kolejne narzędzie startuje za wcześnie, czeka na swoją kolej do końca minimalnego czasu poprzedniego.
export const MIN_SHOW_MS = 1600;
export const DONE_LINGER_MS = 800;

// doneAt = kiedy narzędzie skończyło się (null = jeszcze trwa); since = od kiedy pokazujemy ten stan.
export type Held = { status: LiveStatus; since: number; doneAt: number | null };
export type HoldResult = { next: Held | null; recheckIn: number | null };

// Co pokazać teraz (next) i za ile ms zapytać ponownie (recheckIn; null = nie trzeba). `now` w ms.
export function holdStep(held: Held | null, live: LiveStatus | null, now: number): HoldResult {
  if (!held) return { next: live ? { status: live, since: now, doneAt: null } : null, recheckIn: null };
  // To samo narzędzie nadal w toku (np. rosnące zapytanie): odświeżamy szczegół, czas pokazywania liczymy od początku.
  if (live && held.doneAt === null && held.status.tool === live.tool) return { next: { ...held, status: live }, recheckIn: null };
  const finished: Held = { ...held, doneAt: held.doneAt ?? now };
  const shownUntil = held.since + MIN_SHOW_MS;
  if (live) {
    return now >= shownUntil ? { next: { status: live, since: now, doneAt: null }, recheckIn: null } : { next: finished, recheckIn: shownUntil - now };
  }
  const hideAt = Math.max(shownUntil, (finished.doneAt ?? now) + DONE_LINGER_MS);
  return now >= hideAt ? { next: null, recheckIn: null } : { next: finished, recheckIn: hideAt - now };
}

// Ostatnie narzędzie w toku w odpowiedzi (albo null, gdy żadne nie jest w toku).
export function liveStatus(parts: UIMessage["parts"]): LiveStatus | null {
  for (let i = parts.length - 1; i >= 0; i--) {
    const part = parts[i];
    if (!isToolUIPart(part) || !isRunningState(part.state)) continue;
    const tool = getToolName(part);
    return { tool, detail: DETAILS[tool]?.(part.input) ?? null };
  }
  return null;
}
