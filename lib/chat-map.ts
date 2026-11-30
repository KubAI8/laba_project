// Mapa rozmowy przy suwaku (NEXUS 2100): wąski pasek przy prawej krawędzi okna czatu — każda wiadomość to znacznik o pozycji i wysokości
// proporcjonalnych do jej miejsca w rozmowie (jak minimapa w edytorze kodu), z ramką aktualnego widoku. Pokazuje całą rozmowę
// naraz i pozwala skoczyć do wiadomości. Czyste obliczenia (bez DOM) — pomiary i rysowanie robi app/chat-map.tsx.
import { parseAnswer } from "./answer-format.ts";
import { PIN_MARGIN } from "./pin-scroll.ts";

// Mapa pojawia się dopiero w dłuższej rozmowie: od tylu wiadomości i gdy treść jest co najmniej tyle razy wyższa niż okno.
export const MIN_MESSAGES = 4;
export const MIN_OVERFLOW = 1.5;
const MAX_LABEL = 60;

// Znacznik wiadomości w oknie czatu i selektory do niego — jedno miejsce, bo używają go chat.tsx (przypinanie pytania) i mapa rozmowy.
// W JSX atrybut jest wpisany wprost (data-message-id), a ten sam napis pilnuje test.
export const MESSAGE_ID_ATTRIBUTE = "data-message-id";
export const ALL_MESSAGES_SELECTOR = `[${MESSAGE_ID_ATTRIBUTE}]`;
export const messageSelector = (id: string): string => `[${MESSAGE_ID_ATTRIBUTE}="${id}"]`;

// Pomiar jednej wiadomości w pikselach (odległość góry od początku treści i wysokość) wraz z tym, co o niej wiemy.
// `label` to gotowa podpowiedź (markLabel) — liczy ją komponent z pamięcią podręczną, bo parsowanie odpowiedzi jest najdroższe.
export type MapItem = { id: string; role: "user" | "assistant"; top: number; height: number; tools: number; image: boolean; label: string };

// Znacznik do narysowania: pozycja i wysokość jako ułamki całej treści (0–1).
export type Mark = { id: string; role: "user" | "assistant"; top: number; height: number; tools: boolean; image: boolean; label: string };

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

// Podpowiedź po najechaniu: kto i początek treści. Odpowiedź agenta bez pól formatu („Kategoria:”, „Szkic:”), zdjęcie bez tekstu to „[obraz]”.
export function markLabel(role: "user" | "assistant", text: string, image: boolean): string {
  const who = role === "user" ? "USER" : "AGENT";
  const raw = role === "assistant" ? (parseAnswer(text).lines.map((line) => line.text).find((line) => line.trim() !== "") ?? "") : text;
  const flat = raw.replace(/\s+/g, " ").trim();
  const body = flat === "" ? (image ? "[obraz]" : "") : flat.length > MAX_LABEL ? `${flat.slice(0, MAX_LABEL - 1).trimEnd()}…` : flat;
  return body === "" ? who : `${who}: ${body}`;
}

// `contentHeight` = wysokość treści BEZ odstępu na końcu listy (ten odstęp służy tylko do przypinania pytania u góry).
export function buildMarks(items: MapItem[], contentHeight: number): Mark[] {
  if (contentHeight <= 0) return [];
  return items.map((item) => {
    const top = clamp01(item.top / contentHeight);
    return {
      id: item.id,
      role: item.role,
      top,
      height: Math.min(clamp01(item.height / contentHeight), 1 - top),
      tools: item.tools > 0,
      image: item.image,
      label: item.label,
    };
  });
}

// Czy nowe znaczniki są takie same jak poprzednie — wtedy komponent zostawia stary stan i nie renderuje przycisków od nowa.
export function sameMarks(a: Mark[], b: Mark[]): boolean {
  return (
    a.length === b.length &&
    a.every((mark, i) => {
      const other = b[i];
      return (
        mark.id === other.id &&
        mark.role === other.role &&
        mark.top === other.top &&
        mark.height === other.height &&
        mark.tools === other.tools &&
        mark.image === other.image &&
        mark.label === other.label
      );
    })
  );
}

// Ramka widoku: gdzie w całej rozmowie jest teraz okno (ułamki 0–1; poza treścią, np. w odstępie, jest przycięta do niej).
export function viewport(scrollTop: number, clientHeight: number, contentHeight: number): { top: number; height: number } {
  if (contentHeight <= 0) return { top: 0, height: 1 };
  const top = clamp01(scrollTop / contentHeight);
  return { top, height: Math.min(clamp01(clientHeight / contentHeight), 1 - top) };
}

export const showMap = (contentHeight: number, clientHeight: number, count: number): boolean =>
  count >= MIN_MESSAGES && contentHeight > clientHeight * MIN_OVERFLOW;

// Dokąd przewinąć po kliknięciu znacznika: wiadomość przy górnej krawędzi, z tym samym odstępem co przypięte pytanie.
export const jumpTop = (offsetTop: number): number => Math.max(0, offsetTop - PIN_MARGIN);
