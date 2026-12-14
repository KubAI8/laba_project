import { redirect } from "next/navigation";
import { getUser } from "../../lib/auth/user";
import { getUserDb } from "../../lib/auth/user-db";
import { profileRows, readProfile, type Profile } from "../../lib/profile";
import { DailyCostCounter } from "../cost";
import SiteNav from "../site-nav";
import PageLead from "../page-lead";
import { identityCard } from "../../lib/profile-card";
import ProfileCard from "../profile-card";
import ProfileEditor from "./profile-editor";
import PasswordForm from "./password-form";
import AvatarPicker from "./avatar-picker";
import { getAccountInfo } from "../../lib/auth/account";
import { firstName } from "../../lib/auth/display";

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
  // Dane konta z serwera Supabase (zweryfikowane): czy ma hasło (zmiana czy ustawienie) i jaki avatar.
  const account = await getAccountInfo();
  const initial = (firstName(profile.name) ?? account?.email ?? user.email ?? "?").charAt(0).toLocaleUpperCase("pl-PL");

  return (
    <main className="app">
      <div className="header">
        <div>
          <h1 className="title">Profil</h1>
          <DailyCostCounter />
        </div>
        <SiteNav current="profile" />
      </div>
      <PageLead>To, co agent o Tobie wie, pozwala mu odpowiadać trafniej. Każdą informację możesz poprawić albo usunąć.</PageLead>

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
        {/* Avatar i hasło nie zależą od bazy profilu (zmienia je Supabase Auth), więc sekcje są także przy błędzie odczytu profilu. */}
        <AvatarPicker googleAvatar={account?.googleAvatar ?? null} customAvatar={account?.customAvatar ?? null} initial={initial} />
        <PasswordForm email={account?.email ?? user.email} hasPassword={account?.hasPassword ?? true} />
      </div>
    </main>
  );
}
