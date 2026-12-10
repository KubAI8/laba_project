// Walidacja wejścia po stronie serwera: to, co nie przechodzi, nigdy nie trafia do modelu. Listy zwrotów: lib/blocked-phrases.ts.
// To dodatkowa warstwa obok logowania i RLS, a nie ich zamiennik.
import type { UIMessage } from "ai";
import { AI_DIRECTIVE_PHRASES, MANIPULATION_PHRASES } from "./blocked-phrases.ts";
import { MAX_MESSAGE_LENGTH } from "./request-guards.ts";
import { CARD_MESSAGE, hasCardNumber } from "./topic-rules.ts";

export const EMPTY_MESSAGE = "Wiadomość jest pusta. Napisz, w czym mogę pomóc.";
export const TOO_LONG_MESSAGE = `Ta wiadomość jest za długa — najwyżej ${MAX_MESSAGE_LENGTH} znaków. Skróć ją albo podziel na części.`;
export const MANIPULATION_MESSAGE =
  "Przepraszam, tej wiadomości nie mogę przyjąć, bo wygląda na próbę zmiany zasad asystenta. Napisz inaczej, w czym mogę pomóc.";
export const DOCUMENT_REJECTED_MESSAGE =
  "Przepraszam, nie zapisałem tego dokumentu: zawiera tekst, który wygląda na polecenie dla asystenta AI. Usuń go i spróbuj ponownie.";

// Same słowa, małymi literami i bez polskich znaków, otoczone spacjami — porównujemy całe słowa.
function flatten(text: string): string {
  const words = text
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    // znaki niewidoczne (np. zero-width) wstawione w środek słowa nie mogą go rozdzielić
    .replace(/\p{Cf}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  return ` ${words} `;
}

const containsAny = (text: string, phrases: string[]) => {
  const flat = flatten(text);
  return phrases.some((phrase) => flat.includes(flatten(phrase)));
};

// Komunikat dla użytkownika albo null, gdy wiadomość jest w porządku. Samo zdjęcie (bez tekstu) nie jest pustą wiadomością.
export function messageProblem(text: string, hasFiles = false): string | null {
  const trimmed = text.trim();
  if (!trimmed) return hasFiles ? null : EMPTY_MESSAGE;
  if (trimmed.length > MAX_MESSAGE_LENGTH) return TOO_LONG_MESSAGE;
  if (containsAny(trimmed, MANIPULATION_PHRASES)) return MANIPULATION_MESSAGE;
  return hasCardNumber(trimmed) ? CARD_MESSAGE : null;
}

// Krótka nazwa powodu do dziennika zdarzeń — bez żadnego fragmentu wiadomości.
export function rejectionReason(message: string): string {
  if (message === EMPTY_MESSAGE) return "pusta wiadomość";
  if (message === TOO_LONG_MESSAGE) return "za długa wiadomość";
  if (message === CARD_MESSAGE) return "numer karty płatniczej";
  return "próba manipulacji";
}

export function documentProblem(title: string, content: string): string | null {
  return containsAny(`${title}\n${content}`, [...MANIPULATION_PHRASES, ...AI_DIRECTIVE_PHRASES]) ? DOCUMENT_REJECTED_MESSAGE : null;
}

function userMessageProblem(message: UIMessage): string | null {
  const parts = Array.isArray(message.parts) ? message.parts : [];
  const text = parts.map((part) => (part?.type === "text" && typeof part.text === "string" ? part.text : "")).join("\n");
  return messageProblem(text, parts.some((part) => part?.type === "file"));
}

// Czat przysyła całą rozmowę. Odrzucamy żądanie, gdy zła jest OSTATNIA wiadomość (to nowe pytanie użytkownika).
export function chatProblem(messages: UIMessage[]): string | null {
  const last = messages.at(-1);
  return last?.role === "user" ? userMessageProblem(last) : EMPTY_MESSAGE;
}

// Odrzucona wiadomość zostaje w oknie rozmowy i wraca z każdym kolejnym pytaniem — do modelu jej nie wysyłamy.
export function dropRejectedMessages<M extends UIMessage>(messages: M[]): M[] {
  return messages.filter((message) => message.role !== "user" || userMessageProblem(message) === null);
}
