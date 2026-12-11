import { loadDashboard } from "../../../lib/admin-data";
import { getSupabase } from "../../../lib/supabase";
import { AdminShell, guardAdminPage } from "../admin-page";
import Charts from "./charts";

// Panel: cztery liczby i wykresy z ostatnich 7 dni. Administrator sprawdzany na serwerze PRZED odczytem czegokolwiek.
// Dane liczy serwer kluczem secret; do przeglądarki idą same gotowe liczby.
export default async function DashboardPage() {
  const gate = await guardAdminPage("dashboard", "Panel", "/admin/dashboard");
  if (gate.denied) return gate.denied;

  const db = getSupabase();
  const data = db
    ? await loadDashboard(db).catch((error) => {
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
  const count = (value: number | null) => (value === null ? "brak danych" : value.toLocaleString("pl-PL"));
  const cost = tiles.costUsd === null ? "brak danych" : `≈ $${tiles.costUsd.toLocaleString("pl-PL", { maximumFractionDigits: 4 })}`;
  return (
    <AdminShell current="dashboard" title="Panel">
      <p className="profile-hint">
        Ostatnie 7 dni ({days[0].label} – {days[days.length - 1].label}, czas polski).
      </p>
      <div className="admin-tiles">
        <section className="panel admin-tile">
          <p className="admin-tile-label">Użytkownicy</p>
          <p className="admin-tile-value">{tiles.activeUsers.toLocaleString("pl-PL")}</p>
          <p className="profile-hint">
            Aktywni: mieli wywołanie agenta. Z tabeli api_usage, ostatnie 7 dni. Kont razem: {count(tiles.totalAccounts)}, nowych w 7 dni:{" "}
            {count(tiles.newAccounts)} (Supabase Auth, auth.users).
          </p>
        </section>
        <section className="panel admin-tile">
          <p className="admin-tile-label">Rozmowy</p>
          <p className="admin-tile-value">{count(tiles.conversations)}</p>
          <p className="profile-hint">
            Nowe rozmowy. Z tabeli conversations (funkcja admin_conversation_days), ostatnie 7 dni.
            {tiles.conversations === null && " Funkcji SQL z pliku baza.sql jeszcze nie ma w bazie."}
          </p>
        </section>
        <section className="panel admin-tile">
          <p className="admin-tile-label">Tokeny</p>
          <p className="admin-tile-value">{tiles.tokens.toLocaleString("pl-PL")}</p>
          <p className="profile-hint">Suma wejścia i wyjścia. Z tabeli api_usage, ostatnie 7 dni.</p>
        </section>
        <section className="panel admin-tile">
          <p className="admin-tile-label">Koszty (szacunek)</p>
          <p className="admin-tile-value">{cost}</p>
          <p className="profile-hint">
            Szacunek z tokenów (api_usage, ostatnie 7 dni) i cen modeli pobieranych z OpenRouter.
            {tiles.costUsd === null &&
              (tiles.costMissing.length
                ? ` Nie znaleziono ceny w OpenRouter dla modelu: ${tiles.costMissing.join(", ")}.`
                : " Nie da się policzyć kosztu.")}
          </p>
        </section>
      </div>
      <Charts
        data={{
          labels: days.map((day) => day.label),
          newAccounts: series.newAccounts,
          activeUsers: series.activeUsers,
          conversations: series.conversations,
          tokens: series.tokens,
          costUsd: series.costUsd,
          costMissing: tiles.costMissing,
        }}
      />
    </AdminShell>
  );
}
