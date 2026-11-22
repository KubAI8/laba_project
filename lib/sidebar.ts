import { formatMessageCount, type ConversationSummary } from "./conversations.ts";

// Pasek boczny czatu: krótka lista ostatnich rozmów (pełne zarządzanie — zmiana nazwy, usuwanie — zostaje na stronie /history).
export const SIDEBAR_LIMIT = 30;

export type SidebarItem = { id: string; title: string; meta: string; running: boolean };

// Data jak na /history, formatowana na serwerze (w czasie Warszawy), więc serwer i przeglądarka pokazują to samo.
export function formatSidebarDate(iso: string): string {
  return new Date(iso).toLocaleString("pl-PL", {
    timeZone: "Europe/Warsaw",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function toSidebarItems(conversations: ConversationSummary[], limit = SIDEBAR_LIMIT): SidebarItem[] {
  return conversations.slice(0, limit).map((conversation) => ({
    id: conversation.id,
    title: conversation.title,
    running: conversation.running,
    meta: conversation.running
      ? "◌ agent pracuje…"
      : [formatSidebarDate(conversation.lastMessageAt), conversation.messageCount > 0 ? formatMessageCount(conversation.messageCount) : null]
          .filter(Boolean)
          .join(" · "),
  }));
}
