import type { SupabaseClient } from "@supabase/supabase-js";
import type { UIMessage } from "ai";
import { getRunState, isFreshRun } from "./conversation-runs.ts";

// Zapis i odczyt rozmów (tabele conversations i messages). Tylko serwer — klient bazy przychodzi z lib/supabase.ts.

export const IMAGE_PLACEHOLDER = "[obraz]";
const TITLE_MAX = 60;
// Ile ostatnich wiadomości wraca po odświeżeniu — cała rozmowa i tak jedzie do modelu z każdym pytaniem.
const LOAD_LIMIT = 100;
const LIST_LIMIT = 100;
const CONVERSATIONS_SCANNED = 500;
const RECENT_MESSAGES_SCANNED = 2000;
// Kod Postgresa „unique_violation”: ktoś zajął ten numer wiadomości w tej samej chwili.
const UNIQUE_VIOLATION = "23505";
const MAX_SAVE_ATTEMPTS = 3;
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

// „1 wiadomość”, a od dwóch w górę zawsze „wiadomości” (2, 5, 12, 22…).
export function formatMessageCount(count: number): string {
  return count === 1 ? "1 wiadomość" : `${count} wiadomości`;
}

export type MessageRow = { conversation_id: string; role: "user" | "assistant"; content: string; position: number };

// Para „pytanie + odpowiedź” dostaje kolejne numery po ostatniej zapisanej wiadomości.
// Numer jest unikalny w rozmowie, więc dwa zapisy naraz nie wymieszają się ani nie zdublują wiadomości.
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

// Nazwa rozmowy wpisana przez użytkownika: jedna linia, 1–80 znaków. Cokolwiek innego to null.
export const RENAME_MAX = 80;
export function normalizeTitle(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const title = raw.replace(/\s+/g, " ").trim();
  return title.length >= 1 && title.length <= RENAME_MAX ? title : null;
}

// Zapis po zakończeniu odpowiedzi: jedna rozmowa (tworzona przy pierwszej wiadomości) i jedno zapytanie z dwiema wiadomościami.
// Pusta odpowiedź (np. Stop przed pierwszym słowem) nie zapisuje nic — nie zostaje pytanie bez odpowiedzi.
// firstExchange = to była pierwsza para w rozmowie (wtedy model nadaje jej tytuł).
export async function saveExchange(
  supabase: SupabaseClient,
  { conversationId, user, assistant }: { conversationId: string; user: UIMessage; assistant: UIMessage },
): Promise<{ firstExchange: boolean }> {
  const userContent = messageContent(user);
  const assistantContent = messageContent(assistant);
  if (!userContent || !assistantContent) return { firstExchange: false };

  const created = await supabase
    .from("conversations")
    .upsert({ id: conversationId, title: titleFromText(userContent) }, { onConflict: "id", ignoreDuplicates: true });
  if (created.error) throw created.error;
  // Id rozmowy wymyśla przeglądarka. Gdy należy do kogoś innego, upsert z ignoreDuplicates nic nie robi i nie zgłasza błędu, a wiadomość
  // (z naszym user_id) trafiłaby do cudzej rozmowy. Baza zwraca nam tylko własne wiersze, więc brak wiersza = cudze id: nie zapisujemy.
  const owned = await supabase.from("conversations").select("id").eq("id", conversationId).maybeSingle();
  if (owned.error) throw owned.error;
  if (!owned.data) throw new Error("Rozmowa nie należy do zalogowanej osoby — nic nie zapisano.");

  for (let attempt = 1; ; attempt++) {
    const last = await supabase
      .from("messages")
      .select("position")
      .eq("conversation_id", conversationId)
      .order("position", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (last.error) throw last.error;

    const lastPosition: number = last.data?.position ?? 0;
    const rows = buildExchangeRows(conversationId, lastPosition, userContent, assistantContent);
    const saved = await supabase.from("messages").insert(rows);
    if (!saved.error) return { firstExchange: lastPosition === 0 };
    // Drugi zapis do tej samej rozmowy był szybszy i zajął te numery — liczymy od nowa, nic się nie gubi.
    if (saved.error.code === UNIQUE_VIOLATION && attempt < MAX_SAVE_ATTEMPTS) continue;
    throw saved.error;
  }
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

// Wiadomości jednej rozmowy w kolejności zapisu. Nieznany identyfikator = pusta lista (nowa rozmowa).
export async function loadConversation(supabase: SupabaseClient, id: string): Promise<UIMessage[]> {
  const rows = await supabase
    .from("messages")
    .select("id, role, content")
    .eq("conversation_id", id)
    .order("position", { ascending: false })
    .limit(LOAD_LIMIT);
  if (rows.error) throw rows.error;
  return rowsToMessages((rows.data ?? []).reverse());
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
  return { id, messages: await loadConversation(supabase, id) };
}

// Rozmowa do otwarcia w czacie: zapisane wiadomości plus ewentualne pytanie, na które agent jeszcze odpowiada w tle.
export async function loadConversationView(
  supabase: SupabaseClient,
  id: string,
): Promise<{ messages: UIMessage[]; running: boolean; pendingText: string | null }> {
  // Stan „pracuje” jest dodatkiem: gdy jego odczyt się nie uda, zapisane wiadomości i tak mają się pokazać.
  const [messages, state] = await Promise.all([
    loadConversation(supabase, id),
    getRunState(supabase, id).catch((error) => {
      console.warn("Nie udało się wczytać stanu pracy w tle:", error);
      return { running: false, pendingText: null };
    }),
  ]);
  return { messages, ...state };
}

export type ConversationSummary = {
  id: string;
  title: string;
  createdAt: string;
  // Czas ostatniej wiadomości — po nim sortujemy listę.
  lastMessageAt: string;
  messageCount: number;
  // Agent odpowiada w tle na pytanie w tej rozmowie.
  running: boolean;
};

// Lista do strony /history: rozmowy z najświeższą wiadomością na górze, z liczbą wiadomości.
// Czas ostatniej wiadomości liczymy z ostatnich wiadomości w bazie; rozmowa starsza niż to okno wypada na koniec listy,
// czyli tam, gdzie i tak by była.
export async function listConversations(supabase: SupabaseClient): Promise<ConversationSummary[]> {
  const [conversations, recent] = await Promise.all([
    supabase
      .from("conversations")
      .select("id, title, created_at, running_since, messages(count)")
      .limit(CONVERSATIONS_SCANNED),
    supabase
      .from("messages")
      .select("conversation_id, created_at")
      .order("created_at", { ascending: false })
      .limit(RECENT_MESSAGES_SCANNED),
  ]);
  if (conversations.error) throw conversations.error;
  if (recent.error) throw recent.error;

  const lastMessageAt = new Map<string, string>();
  for (const row of recent.data ?? []) {
    if (!lastMessageAt.has(row.conversation_id)) lastMessageAt.set(row.conversation_id, row.created_at);
  }

  return (conversations.data ?? [])
    .map((row) => {
      const running = isFreshRun(row.running_since);
      return {
        id: row.id as string,
        // Tytuł pokazujemy w całości — ręcznie zmieniona nazwa może być dłuższa niż tymczasowa z pytania.
        title: (row.title as string | null)?.trim() || "Nowa rozmowa",
        createdAt: row.created_at as string,
        // Pierwsze pytanie w toku nie ma jeszcze wiadomości — wtedy liczy się początek pracy.
        lastMessageAt: lastMessageAt.get(row.id) ?? (running ? (row.running_since as string) : (row.created_at as string)),
        messageCount: (row.messages?.[0]?.count as number | undefined) ?? 0,
        running,
      };
    })
    // Rozmowa bez wiadomości pokazuje się tylko, gdy agent właśnie odpowiada na jej pierwsze pytanie.
    .filter((conversation) => conversation.messageCount > 0 || conversation.running)
    .sort((a, b) => Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt))
    .slice(0, LIST_LIMIT);
}

// Tytuł z modelu: podmieniamy tylko tymczasowy (z pytania), żeby nie nadpisać nazwy, którą użytkownik zdążył wpisać.
export async function setGeneratedTitle(
  supabase: SupabaseClient,
  id: string,
  provisionalTitle: string,
  title: string,
): Promise<void> {
  const updated = await supabase.from("conversations").update({ title }).eq("id", id).eq("title", provisionalTitle);
  if (updated.error) throw updated.error;
}

export async function renameConversation(supabase: SupabaseClient, id: string, title: string): Promise<void> {
  const updated = await supabase.from("conversations").update({ title }).eq("id", id);
  if (updated.error) throw updated.error;
}

// Usuwa rozmowę razem z wiadomościami. Rozmowy, w której agent jeszcze odpowiada, nie ruszamy —
// po zakończeniu zapisałby odpowiedź do rozmowy, której już nie ma.
export async function deleteConversation(supabase: SupabaseClient, id: string): Promise<"deleted" | "busy"> {
  if ((await getRunState(supabase, id)).running) return "busy";
  const messages = await supabase.from("messages").delete().eq("conversation_id", id);
  if (messages.error) throw messages.error;
  const conversation = await supabase.from("conversations").delete().eq("id", id);
  if (conversation.error) throw conversation.error;
  return "deleted";
}
