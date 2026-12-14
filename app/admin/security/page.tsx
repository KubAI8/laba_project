import { redirect } from "next/navigation";
import { getUser } from "../../../lib/auth/user";
import { recordEvent } from "../../../lib/auth/security-log";
import { isAdminEmail } from "../../../lib/admin-emails";
import { getSupabase } from "../../../lib/supabase";
import { loadSecurityReport } from "../../../lib/security-report";
import { formatWarsaw } from "../../../lib/warsaw-time";
import { DailyCostCounter } from "../../cost";
import SiteNav from "../../site-nav";
import PageLead from "../../page-lead";
import AdminNav from "../admin-nav";
import "../admin.css";

// Panel bezpieczeństwa: tylko administrator. Sprawdzenie jest tutaj, na serwerze, PRZED odczytem czegokolwiek.
export default async function SecurityPage() {
  const user = await getUser();
  if (!user) redirect("/login");
  const header = (
    <div className="header">
      <div>
        <h1 className="title">Bezpieczeństwo</h1>
        <DailyCostCounter />
      </div>
      <SiteNav current="panel" />
    </div>
  );
  const adminNav = (
    <>
      <AdminNav current="security" />
      <PageLead>Limity, alerty i ostatnie zdarzenia bezpieczeństwa: kto trafił na limit, kogo zatrzymał filtr i kto zablokował konto.</PageLead>
    </>
  );
  if (!isAdminEmail(user.email)) {
    await recordEvent("brak dostępu", "wejście na stronę /admin/security");
    return (
      <main className="app admin">
        {header}
        {adminNav}
        <div className="panel">
          <p className="error">Brak dostępu. Tę stronę widzi tylko administrator.</p>
        </div>
      </main>
    );
  }

  const db = getSupabase();
  const report = db
    ? await loadSecurityReport(db).catch((error) => {
        console.warn("Nie udało się wczytać danych panelu:", error);
        return null;
      })
    : null;

  return (
    <main className="app admin">
      {header}
      {adminNav}
      {!report ? (
        <div className="panel">
          <p className="error">Nie udało się odczytać danych. Odśwież stronę za chwilę.</p>
        </div>
      ) : (
        <>
          <section className="panel">
            <h2>Bieżący dzień</h2>
            <p>
              Liczony od <strong>{formatWarsaw(report.day.since)}</strong> (czas polski). Limit odnowi się za{" "}
              <strong>{report.day.left}</strong>.
            </p>
            <p className="profile-hint">Dzienny limit: {report.dailyLimit.toLocaleString("pl-PL")} tokenów na osobę.</p>
          </section>

          <section className="panel">
            <h2>Alerty: limity dzisiaj</h2>
            {report.alerts.length === 0 && report.nearLimit.length === 0 && (
              <p className="profile-hint">Dziś nikt nie przekroczył limitu ani nie zużył 80% dziennego limitu.</p>
            )}
            <ul className="security-list">
              {report.nearLimit.map((user, index) => (
                <li key={`near|${index}|${user.email}`} className="profile-item">
                  <strong>{user.email}</strong>
                  <span>zużył {user.percent}% dziennego limitu</span>
                  <span className="profile-hint">
                    {user.tokens.toLocaleString("pl-PL")} z {report.dailyLimit.toLocaleString("pl-PL")} tokenów
                  </span>
                </li>
              ))}
              {report.alerts.map((alert) => (
                <li key={`${alert.email}|${alert.kind}`} className="profile-item">
                  <strong>{alert.email}</strong>
                  <span>{alert.kind}</span>
                  <span className="profile-hint">ostatnio {formatWarsaw(alert.last)}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="panel">
            <h2>Top użytkownicy dziś (tokeny)</h2>
            {report.top.length === 0 && <p className="profile-hint">Dziś nie było jeszcze żadnych wywołań.</p>}
            <ol className="security-list">
              {report.top.map((entry, index) => (
                <li key={`${index}|${entry.email}`} className="profile-item">
                  <strong>
                    {index + 1}. {entry.email}
                  </strong>
                  <span>{entry.tokens.toLocaleString("pl-PL")} tokenów</span>
                  <span className="profile-hint">wywołania: {entry.calls}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="panel">
            <h2>Logi: 50 ostatnich zdarzeń</h2>
            {report.events.length === 0 && <p className="profile-hint">Brak zdarzeń.</p>}
            <ul className="security-list">
              {report.events.map((event) => (
                <li key={event.id} className="profile-item">
                  <span className="profile-hint">{formatWarsaw(event.created_at)}</span>
                  <strong>{event.kind}</strong>
                  <span>{event.reason}</span>
                  <span className="profile-hint">{event.user_email ?? "(brak adresu)"}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </main>
  );
}
