import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "../lib/session";
import { tomorrowWarsaw } from "../lib/travel";
import { loadLastConversation } from "../lib/conversations";
import { getSupabase } from "../lib/supabase";
import Chat from "./chat";
import Login from "./login";

// Komponent serwerowy: decyzję „czat czy hasło” podejmuje serwer, nie przeglądarka.
export default async function Home() {
  const cookieStore = await cookies();
  const loggedIn = isValidSession(cookieStore.get(SESSION_COOKIE)?.value);
  if (!loggedIn) return <Login />;

  // Ostatnia rozmowa z bazy (po sprawdzeniu sesji). Brak bazy albo błąd odczytu = pusty czat, bez wywrotki strony.
  let last: Awaited<ReturnType<typeof loadLastConversation>> = null;
  const supabase = getSupabase();
  if (supabase) {
    try {
      last = await loadLastConversation(supabase);
    } catch (error) {
      console.error("Nie udało się wczytać rozmowy:", error);
    }
  }

  // Domyślna data podróży z serwera — bez rozjazdu dat przy hydratacji.
  return (
    <Chat
      travelDate={tomorrowWarsaw()}
      conversationId={last?.id ?? randomUUID()}
      initialMessages={last?.messages ?? []}
    />
  );
}
