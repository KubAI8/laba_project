import { randomUUID } from "node:crypto";
import Link from "next/link";
import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "../../lib/session";
import { formatMessageCount, listConversations, type ConversationSummary } from "../../lib/conversations";
import { getSupabase } from "../../lib/supabase";
import Login from "../login";
import ThemeToggle from "../theme-toggle";
import AutoRefresh from "./auto-refresh";
import HistoryItem from "./history-item";

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("pl-PL", {
    timeZone: "Europe/Warsaw",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Lista zapisanych rozmów — tylko po zalogowaniu. Dane czyta serwer, przeglądarka dostaje gotowy HTML.
export default async function HistoryPage() {
  const cookieStore = await cookies();
  if (!isValidSession(cookieStore.get(SESSION_COOKIE)?.value)) return <Login />;

  let conversations: ConversationSummary[] = [];
  let failed = false;
  const supabase = getSupabase();
  if (supabase) {
    try {
      conversations = await listConversations(supabase);
    } catch (error) {
      console.warn("Nie udało się wczytać historii:", error); // strona pokazuje własny komunikat, więc bez czerwonej nakładki dev
      failed = true;
    }
  }

  return (
    <main className="app">
      <div className="header">
        <div>
          <h1 className="title">Historia rozmów</h1>
          <Link href="/" className="subtle">← Wróć do czatu</Link>
        </div>
        <div className="header-actions">
          {/* Nowa rozmowa = świeży identyfikator w adresie; w bazie powstaje dopiero z pierwszą wiadomością. */}
          <Link href={`/?c=${randomUUID()}`} prefetch={false} className="btn btn-ghost btn-small">
            Nowa rozmowa
          </Link>
          <ThemeToggle />
        </div>
      </div>

      <AutoRefresh active={conversations.some((conversation) => conversation.running)} />
      <div className="panel">
        {failed ? (
          <p className="empty">Nie udało się wczytać historii. Spróbuj odświeżyć stronę.</p>
        ) : conversations.length === 0 ? (
          <div>
            {/* Głosem agenta — jak komunikat pustego czatu. */}
            <p className="empty">
              Cisza w eterze… W archiwum Studia Nova nie ma jeszcze żadnej rozmowy, a kawa stygnie. Napisz pierwsze
              pytanie — zapamiętam je na wieki (no, dopóki nie klikniesz „Usuń”).
            </p>
            <p style={{ textAlign: "center" }}>
              <Link href={`/?c=${randomUUID()}`} prefetch={false} className="btn btn-small">
                Zacznij pierwszą rozmowę →
              </Link>
            </p>
          </div>
        ) : (
          <ul className="history-list">
            {conversations.map((conversation) => (
              <HistoryItem
                key={conversation.id}
                id={conversation.id}
                title={conversation.title}
                running={conversation.running}
                meta={[
                  conversation.running ? "⏳ agent pracuje…" : null,
                  formatDate(conversation.lastMessageAt),
                  conversation.messageCount > 0 ? formatMessageCount(conversation.messageCount) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              />
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
