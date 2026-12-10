import { redirect } from "next/navigation";
import { getUser } from "../../lib/auth/user";
import { getSupabase } from "../../lib/supabase";
import { polishTime } from "../../lib/briefing";
import { listBriefings, splitLinks, type StoredBriefing } from "../../lib/briefing-list";
import { DailyCostCounter } from "../cost";
import SiteNav from "../site-nav";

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

      {!supabase || failed || briefings.length === 0 ? (
        <div className="panel">
          <p className="empty">
            {!supabase
              ? "Baza nie jest skonfigurowana (SUPABASE_URL, SUPABASE_SECRET_KEY)."
              : failed
                ? "Nie udało się wczytać briefingów. Spróbuj odświeżyć stronę."
                : "Nie ma jeszcze żadnego briefingu. Pierwszy pojawi się po uruchomieniu z harmonogramu."}
          </p>
        </div>
      ) : (
        // Zwinięta lista (natywne <details>): w nagłówku czas, wyzwalacz i status, po kliknięciu pełna treść.
        briefings.map((briefing) => (
          <details key={briefing.id} className="panel">
            <summary style={{ cursor: "pointer", lineHeight: 2 }}>
              <time dateTime={briefing.created_at} style={{ fontWeight: 600, marginRight: 8 }}>
                {polishTime(new Date(briefing.created_at))}
              </time>
              <span className="travel-badge travel-badge-loading" style={{ marginRight: 6 }}>
                {briefing.trigger_type}
              </span>
              <span className={`travel-badge ${briefing.status === "ok" ? "travel-badge-ok" : "travel-badge-missing"}`}>
                {briefing.status}
              </span>
            </summary>
            <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", marginBottom: 0 }}>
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
