import { randomUUID } from "node:crypto";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "../../lib/auth/user";
import { getUserDb } from "../../lib/auth/user-db";
import { formatMessageCount, listConversations, type ConversationSummary } from "../../lib/conversations";
import { groupByDay, nodeSize, timeLabel } from "../../lib/history-timeline";
import NewConversationButton from "../new-conversation-button";
import { DailyCostCounter } from "../cost";
import SiteNav from "../site-nav";
import PageLead from "../page-lead";
import AutoRefresh from "./auto-refresh";
import HistoryItem from "./history-item";

// Historia jako oś czasu: rozmowy pogrupowane po dniach (lib/history-timeline.ts), z godziną po lewej i węzłem na pionowej linii.
// Lista zapisanych rozmów — tylko po zalogowaniu. Dane czyta serwer, przeglądarka dostaje gotowy HTML.
export default async function HistoryPage() {
  if (!(await getUser())) redirect("/login");

  let conversations: ConversationSummary[] = [];
  let failed = false;
  const supabase = await getUserDb();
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
          <DailyCostCounter />
        </div>
        <SiteNav current="history" />
      </div>
      <PageLead>Tu są Twoje zapisane rozmowy z agentem. Wybierz jedną, żeby do niej wrócić, albo zacznij nową.</PageLead>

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
              Cisza w eterze… W archiwum nie ma jeszcze żadnej rozmowy, a kawa stygnie. Napisz pierwsze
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
