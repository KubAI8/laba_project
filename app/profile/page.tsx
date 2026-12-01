import { redirect } from "next/navigation";
import { getUser } from "../../lib/auth/user";
import { getUserDb } from "../../lib/auth/user-db";
import { profileRows, readProfile, type Profile } from "../../lib/profile";
import SiteNav from "../site-nav";
import { identityCard } from "../../lib/profile-card";
import ProfileCard from "../profile-card";
import ProfileEditor from "./profile-editor";
import PasswordForm from "./password-form";

// Profil użytkownika, który agent zapamiętał — tylko po zalogowaniu. Dane czyta serwer, edycja idzie przez /api/profile.
export default async function ProfilePage() {
  const user = await getUser();
  if (!user) redirect("/login");

  let profile: Profile = { name: null, preferences: {} };
  let failed = false;
  const supabase = await getUserDb();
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
        {/* Hasło nie zależy od bazy profilu (zmienia je Supabase Auth), więc sekcja jest także przy błędzie odczytu profilu. */}
        <PasswordForm email={user.email} />
      </div>
    </main>
  );
}
