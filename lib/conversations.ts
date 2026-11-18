import type { SupabaseClient } from "@supabase/supabase-js";
import type { UIMessage } from "ai";

// Zapis i odczyt rozmów (tabele conversations i messages). Tylko serwer — klient bazy przychodzi z lib/supabase.ts.

export const IMAGE_PLACEHOLDER = "[obraz]";
const TITLE_MAX = 60;
// Ile ostatnich wiadomości wraca po odświeżeniu — cała rozmowa i tak jedzie do modelu z każdym pytaniem.
const LOAD_LIMIT = 100;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Identyfikator rozmowy wymyśla aplikacja, więc przed zapisem traktujemy go jak dane z zewnątrz.
export function isConversationId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

// Do bazy idzie sam tekst. Obrazy (zdjęcie od użytkownika, wynik generujObraz) zamieniamy na krótki dopisek —
// base64 potrafi mieć kilka MB i nie ma po co leżeć w tabeli.
export function messageContent(message: Pick<UIMessage, "parts">): string {
  const chunks: string[] = [];
  for (const part of message.parts) {
    if (part.type === "text") {
      const text = part.text.trim();
      if (text) chunks.push(text);
    } else if (part.type === "file" && part.mediaType.startsWith("image/")) {
      chunks.push(IMAGE_PLACEHOLDER);
    } else if (part.type === "tool-generujObraz" && part.state === "output-available") {
      chunks.push(IMAGE_PLACEHOLDER);
    }
  }
  return chunks.join("\n\n");
}

export function titleFromText(text: string): string {
  const oneLine = text.replace(/\s+/g, " ").trim();
  if (!oneLine) return "Nowa rozmowa";
  return oneLine.length > TITLE_MAX ? `${oneLine.slice(0, TITLE_MAX - 1)}…` : oneLine;
}

export type MessageRow = { conversation_id: string; role: "user" | "assistant"; content: string; position: number };

// Para „pytanie + odpowiedź” dostaje kolejne numery po ostatniej zapisanej wiadomości.
// Numer jest unikalny w rozmowie, więc drugi zapis tej samej pary (np. z drugiej karty) zostanie odrzucony przez bazę.
export function buildExchangeRows(
  conversationId: string,
  lastPosition: number,
  userContent: string,
  assistantContent: string,
): MessageRow[] {
  return [
    { conversation_id: conversationId, role: "user", content: userContent, position: lastPosition + 1 },
    { conversation_id: conversationId, role: "assistant", content: assistantContent, position: lastPosition + 2 },
  ];
}

// Zapis po zakończeniu odpowiedzi: jedna rozmowa (tworzona przy pierwszej wiadomości) i jedno zapytanie z dwiema wiadomościami.
// Pusta odpowiedź (np. Stop przed pierwszym słowem) nie zapisuje nic — nie zostaje pytanie bez odpowiedzi.
export async function saveExchange(
  supabase: SupabaseClient,
  { conversationId, user, assistant }: { conversationId: string; user: UIMessage; assistant: UIMessage },
): Promise<void> {
  const userContent = messageContent(user);
  const assistantContent = messageContent(assistant);
  if (!userContent || !assistantContent) return;

  const created = await supabase
    .from("conversations")
    .upsert({ id: conversationId, title: titleFromText(userContent) }, { onConflict: "id", ignoreDuplicates: true });
  if (created.error) throw created.error;

  const last = await supabase
    .from("messages")
    .select("position")
    .eq("conversation_id", conversationId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (last.error) throw last.error;

  const rows = buildExchangeRows(conversationId, last.data?.position ?? 0, userContent, assistantContent);
  const saved = await supabase.from("messages").insert(rows);
  if (saved.error) throw saved.error;
}

type StoredRow = { id: string; role: string; content: string };

export function rowsToMessages(rows: StoredRow[]): UIMessage[] {
  return rows
    .filter((row) => row.role === "user" || row.role === "assistant")
    .map((row) => ({
      id: row.id,
      role: row.role as "user" | "assistant",
      parts: [{ type: "text" as const, text: row.content }],
    }));
}

// „Ostatnia rozmowa” = ta, w której jest najnowsza wiadomość. Puste rozmowy nie liczą się.
export async function loadLastConversation(
  supabase: SupabaseClient,
): Promise<{ id: string; messages: UIMessage[] } | null> {
  const latest = await supabase
    .from("messages")
    .select("conversation_id")
    .order("created_at", { ascending: false })
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latest.error) throw latest.error;
  if (!latest.data) return null;

  const id: string = latest.data.conversation_id;
  const rows = await supabase
    .from("messages")
    .select("id, role, content")
    .eq("conversation_id", id)
    .order("position", { ascending: false })
    .limit(LOAD_LIMIT);
  if (rows.error) throw rows.error;
  return { id, messages: rowsToMessages((rows.data ?? []).reverse()) };
}
