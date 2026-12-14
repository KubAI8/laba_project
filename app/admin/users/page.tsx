import { loadUserRows } from "../../../lib/admin-data";
import { getSupabase } from "../../../lib/supabase";
import { AdminShell, guardAdminPage } from "../admin-page";
import UsersTable from "./users-table";

// Użytkownicy: lista kont z zużyciem i przyciskiem blokady. Administrator sprawdzany na serwerze PRZED odczytem czegokolwiek;
// samą blokadę wykonuje akcja serwera (actions.ts), która sprawdza go jeszcze raz.
export default async function UsersPage() {
  const gate = await guardAdminPage("users", "Użytkownicy", "/admin/users");
  if (gate.denied) return gate.denied;

  const db = getSupabase();
  const rows = db
    ? await loadUserRows(db, gate.admin.id).catch((error) => {
        console.warn("Nie udało się wczytać użytkowników:", error);
        return null;
      })
    : null;
  return (
    <AdminShell current="users" title="Użytkownicy" lead="Konta i ich zużycie. Zablokowane konto nie może korzystać z agenta; blokadę zdejmiesz tym samym przyciskiem.">
      {!rows ? (
        <div className="panel">
          <p className="error">Nie udało się odczytać danych. Odśwież stronę za chwilę.</p>
        </div>
      ) : (
        <>
          <UsersTable rows={rows} />
          <p className="profile-hint">
            Skąd liczby: konta, data założenia i ostatnie logowanie z Supabase Auth (auth.users); tokeny z tabeli api_usage (7 dni i dziś, czas polski);
            zablokowane próby z tabeli security_events (ostatnie 7 dni); rozmowy z tabeli conversations (wszystkie, funkcja admin_conversation_totals).
          </p>
        </>
      )}
    </AdminShell>
  );
}
