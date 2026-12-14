import { redirect } from "next/navigation";
import { getUser } from "../../lib/auth/user";
import { getSupabase } from "../../lib/supabase";
import { formatWarsawShort } from "../../lib/warsaw-time";
import { listBriefings, splitLinks, type StoredBriefing } from "../../lib/briefing-list";
import { DailyCostCounter } from "../cost";
import SiteNav from "../site-nav";
import PageLead from "../page-lead";

// Zapisane raporty (poranne briefingi i notatki z webhooka) — tylko po zalogowaniu. Dane czyta serwer.
export default async function BriefingsPage() {
  if (!(await getUser())) redirect("/login");

  let briefings: StoredBriefing[] = [];
  let failed = false;
  // Klucz secret dopiero po sprawdzeniu sesji: tabela briefings jest wspólna i nie ma polityk dla użytkowników.
  const supabase = getSupabase();
  if (supabase) {
    try {
      briefings = await listBriefings(supabase);
    } catch (error) {
      console.warn("Nie udało się wczytać briefingów:", error);
      failed = true;
    }
  }

  return (
    <main className="app">
      <div className="header">
        <div>
          <h1 className="title">Briefingi</h1>
          <DailyCostCounter />
        </div>
        <SiteNav current="briefings" />
      </div>
      <PageLead>Poranne briefingi przygotowane z harmonogramu oraz notatki z webhooka. Kliknij wiersz, żeby zobaczyć całą treść.</PageLead>

      {!supabase || failed || briefings.length === 0 ? (
        <div className="panel">
          <p className="empty">
            {!supabase || failed
              ? "Nie udało się wczytać briefingów. Spróbuj odświeżyć stronę za chwilę."
              : "Nie ma jeszcze żadnego briefingu. Pierwszy pojawi się rano, gdy agent uruchomi się z harmonogramu."}
          </p>
        </div>
      ) : (
        // Zwinięta lista (natywne <details>): w nagłówku czas, wyzwalacz i status, po kliknięciu pełna treść.
        briefings.map((briefing) => (
          <details key={briefing.id} className="panel">
            <summary className="briefing-summary">
              <time dateTime={briefing.created_at}>{formatWarsawShort(briefing.created_at)}</time>
              <span className="travel-badge travel-badge-loading">{briefing.trigger_type}</span>
              <span className={`travel-badge ${briefing.status === "ok" ? "travel-badge-ok" : "travel-badge-missing"}`}>
                {briefing.status === "ok" ? "gotowy" : briefing.status}
              </span>
            </summary>
            <p className="briefing-body">
              {splitLinks(briefing.content).map((part, i) =>
                i % 2 ? (
                  <a key={i} href={part} target="_blank" rel="noopener noreferrer" title={part}>
                    otwórz artykuł ↗
                  </a>
                ) : (
                  part
                ),
              )}
            </p>
          </details>
        ))
      )}
    </main>
  );
}
