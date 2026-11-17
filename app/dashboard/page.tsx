import Link from "next/link";
import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "../../lib/session";
import { tomorrowWarsaw } from "../../lib/travel";
import Login from "../login";
import ThemeToggle from "../theme-toggle";
import TravelAssistant from "../travel-assistant";

// Asystent podróży pod osobnym adresem — tylko po zalogowaniu. Decyzję podejmuje serwer, tak jak na stronie czatu.
// Ten sam asystent jest też zakładką „Podróż” w czacie.
export default async function DashboardPage() {
  const cookieStore = await cookies();
  if (!isValidSession(cookieStore.get(SESSION_COOKIE)?.value)) return <Login />;
  return (
    <main className="app app-wide">
      <div className="header">
        <div>
          <h1 className="title">Asystent podróży</h1>
          <Link href="/" className="subtle">← Wróć do czatu</Link>
        </div>
        <div className="header-actions">
          <ThemeToggle />
        </div>
      </div>
      {/* Domyślna data liczona na serwerze — przeglądarka dostaje gotową wartość, bez rozjazdu przy hydratacji. */}
      <TravelAssistant defaultDate={tomorrowWarsaw()} />
    </main>
  );
}
