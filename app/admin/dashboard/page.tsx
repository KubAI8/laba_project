import Link from "next/link";
import { loadDashboard } from "../../../lib/admin-data";
import { parsePeriod, PERIODS } from "../../../lib/admin-stats";
import { getSupabase } from "../../../lib/supabase";
import { AdminShell, guardAdminPage } from "../admin-page";
import Charts from "./charts";

// Panel: cztery liczby i wykresy z ostatnich 7 albo 30 dni (?okres=7 / ?okres=30). Administrator sprawdzany na serwerze PRZED odczytem
// czegokolwiek, także przed odczytem adresu strony. Dane liczy serwer kluczem secret; do przeglądarki idą same gotowe liczby.
export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const gate = await guardAdminPage("dashboard", "Panel", "/admin/dashboard");
  if (gate.denied) return gate.denied;
  const period = parsePeriod((await searchParams).okres);

  const db = getSupabase();
  const data = db
    ? await loadDashboard(db, Date.now(), period).catch((error) => {
        console.warn("Nie udało się wczytać danych panelu:", error);
        return null;
      })
    : null;
  if (!data) {
    return (
      <AdminShell current="dashboard" title="Panel">
        <div className="panel">
          <p className="error">Nie udało się odczytać danych. Odśwież stronę za chwilę.</p>
        </div>
      </AdminShell>
    );
  }

  const { tiles, series, days } = data;
  const number = (value: number) => value.toLocaleString("pl-PL");
  const count = (value: number | null) => (value === null ? "brak danych" : number(value));
  const cost = tiles.costUsd === null ? "brak danych" : `≈ $${tiles.costUsd.toLocaleString("pl-PL", { maximumFractionDigits: 4 })}`;
  const unknown = tiles.costUnknownCalls;
  return (
    <AdminShell current="dashboard" title="Panel" lead="Cztery liczby i wykresy z wybranego okresu. Dane są tylko do odczytu; wybierz 7 albo 30 dni.">
      <div className="admin-period">
        <nav className="tabs" aria-label="Okres">
          {PERIODS.map((option) => (
            <Link
              key={option}
              href={`/admin/dashboard?okres=${option}`}
              prefetch={false}
              aria-current={period === option ? "true" : undefined}
              className={`btn btn-ghost btn-small${period === option ? " nav-current" : ""}`}
            >
              {option} dni
            </Link>
          ))}
        </nav>
        <p className="profile-hint">
          Ostatnie {period} dni ({days[0].label} – {days[days.length - 1].label}, czas polski).
        </p>
      </div>
      <div className="admin-tiles">
        <section className="panel admin-tile">
          <p className="admin-tile-label">Użytkownicy</p>
          <p className="admin-tile-value">{number(tiles.activeUsers)}</p>
          <p className="profile-hint">
            Aktywni: mieli wywołanie agenta. Z tabeli api_usage, ostatnie {period} dni. Kont razem: {count(tiles.totalAccounts)}, nowych w {period} dni:{" "}
            {count(tiles.newAccounts)} (Supabase Auth, auth.users).
          </p>
        </section>
        <section className="panel admin-tile">
          <p className="admin-tile-label">Rozmowy</p>
          <p className="admin-tile-value">{count(tiles.conversations)}</p>
          <p className="profile-hint">
            Nowe rozmowy. Z tabeli conversations (funkcja admin_conversation_days), ostatnie {period} dni.
            {tiles.conversations === null && " Funkcji SQL z pliku baza.sql jeszcze nie ma w bazie."}
          </p>
        </section>
        <section className="panel admin-tile">
          <p className="admin-tile-label">Tokeny</p>
          <p className="admin-tile-value">{number(tiles.tokens)}</p>
          <p className="profile-hint">
            Wejściowe: {number(tiles.inputTokens)}, wyjściowe: {number(tiles.outputTokens)}. Z tabeli api_usage, ostatnie {period} dni.
          </p>
        </section>
        <section className="panel admin-tile">
          <p className="admin-tile-label">Koszty (szacunek)</p>
          <p className="admin-tile-value">{cost}</p>
          <p className="profile-hint">
            Szacunek z tokenów (api_usage, ostatnie {period} dni) i cen modeli pobieranych z OpenRouter.
            {unknown > 0 &&
              ` Nie znamy kosztu dla ${number(unknown)} z ${number(tiles.costCalls)} wywołań (brak ceny w OpenRouter dla: ${tiles.costMissing.join(", ")})${
                tiles.costUsd === null ? "." : ", więc kwota ich nie zawiera."
              }`}
          </p>
        </section>
      </div>
      <Charts
        data={{
          period,
          labels: days.map((day) => day.label),
          newAccounts: series.newAccounts,
          activeUsers: series.activeUsers,
          conversations: series.conversations,
          inputTokens: series.inputTokens,
          outputTokens: series.outputTokens,
          costUsd: series.costUsd,
          costMissing: tiles.costMissing,
          costUnknownCalls: unknown,
        }}
      />
    </AdminShell>
  );
}
