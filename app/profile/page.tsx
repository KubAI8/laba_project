import Link from "next/link";
import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "../../lib/session";
import { formatValue, readProfile, type Profile } from "../../lib/profile";
import { getSupabase } from "../../lib/supabase";
import Login from "../login";
import ThemeToggle from "../theme-toggle";
import ProfileEditor from "./profile-editor";

// Profil użytkownika, który agent zapamiętał — tylko po zalogowaniu. Dane czyta serwer, edycja idzie przez /api/profile.
export default async function ProfilePage() {
  const cookieStore = await cookies();
  if (!isValidSession(cookieStore.get(SESSION_COOKIE)?.value)) return <Login />;

  let profile: Profile = { name: null, preferences: {} };
  let failed = false;
  const supabase = getSupabase();
  if (supabase) {
    try {
      profile = await readProfile(supabase);
    } catch (error) {
      console.warn("Nie udało się wczytać profilu:", error); // strona pokazuje własny komunikat, więc bez czerwonej nakładki dev
      failed = true;
    }
  } else {
    failed = true;
  }

  const entries = Object.entries(profile.preferences).map(([key, value]) => ({
    key,
    label: key.replace(/[_-]+/g, " "),
    value: formatValue(value),
  }));

  return (
    <main className="app">
      <div className="header">
        <div>
          <h1 className="title">Profil</h1>
          <Link href="/" className="subtle">← Wróć do czatu</Link>
        </div>
        <div className="header-actions">
          <ThemeToggle />
        </div>
      </div>

      <div className="panel">
        {failed ? (
          <p className="empty">Nie udało się wczytać profilu — brak połączenia z bazą. Sprawdź internet i odśwież stronę.</p>
        ) : (
          <ProfileEditor name={profile.name} entries={entries} />
        )}
      </div>
    </main>
  );
}
