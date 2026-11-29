import { randomUUID } from "node:crypto";
import Link from "next/link";
import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "../../lib/session";
import { formatMessageCount, listConversations, type ConversationSummary } from "../../lib/conversations";
import { groupByDay, nodeSize, timeLabel } from "../../lib/history-timeline";
import { getSupabase } from "../../lib/supabase";
import Login from "../login";
import NewConversationButton from "../new-conversation-button";
import SiteNav from "../site-nav";
import AutoRefresh from "./auto-refresh";
import HistoryItem from "./history-item";

// Historia jako oś czasu: rozmowy pogrupowane po dniach (lib/history-timeline.ts), z godziną po lewej i węzłem na pionowej linii.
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
        <h1 className="title">Historia rozmów</h1>
        <SiteNav current="history" />
      </div>

      <AutoRefresh active={conversations.some((conversation) => conversation.running)} />
      <div className="page-actions">
        <NewConversationButton className="btn btn-small" />
      </div>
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
          <ol className="timeline" aria-label="Rozmowy według dni">
            {groupByDay(conversations, new Date()).map((group) => (
              <li key={group.key} className="timeline-day">
                <h2 className="timeline-day-label">{group.label}</h2>
                <ul className="history-list timeline-items">
                  {group.items.map((conversation) => (
                    <HistoryItem
                      key={conversation.id}
                      id={conversation.id}
                      title={conversation.title}
                      running={conversation.running}
                      time={timeLabel(conversation.lastMessageAt)}
                      nodeSize={nodeSize(conversation.messageCount)}
                      // Data jest w etykiecie dnia, a godzina po lewej — w opisie zostaje stan i liczba wiadomości.
                      meta={[conversation.running ? "◌ agent pracuje…" : null, conversation.messageCount > 0 ? formatMessageCount(conversation.messageCount) : null]
                        .filter(Boolean)
                        .join(" · ")}
                    />
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        )}
      </div>
    </main>
  );
}
