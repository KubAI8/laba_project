import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "../../lib/session";
import { profileRows, readProfile, type Profile } from "../../lib/profile";
import { getSupabase } from "../../lib/supabase";
import Login from "../login";
import SiteNav from "../site-nav";
import { identityCard } from "../../lib/profile-card";
import ProfileCard from "../profile-card";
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

  const { core, other } = profileRows(profile);

  return (
    <main className="app">
      <div className="header">
        <h1 className="title">Profil</h1>
        <SiteNav current="profile" />
      </div>

      <div className="panel">
        {failed ? (
          <p className="empty">Nie udało się wczytać profilu — brak połączenia z bazą. Sprawdź internet i odśwież stronę.</p>
        ) : (
          <>
            {/* Karta tożsamości agenta: podsumowanie z tych samych danych co edytowalne listy poniżej. */}
            <ProfileCard card={identityCard(profile)} />
            <ProfileEditor name={profile.name} core={core} other={other} />
          </>
        )}
      </div>
    </main>
  );
}
