import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "../lib/session";
import { tomorrowWarsaw } from "../lib/travel";
import Chat from "./chat";
import Login from "./login";

// Komponent serwerowy: decyzję „czat czy hasło” podejmuje serwer, nie przeglądarka.
export default async function Home() {
  const cookieStore = await cookies();
  const loggedIn = isValidSession(cookieStore.get(SESSION_COOKIE)?.value);

  // Domyślna data podróży z serwera — bez rozjazdu dat przy hydratacji.
  return loggedIn ? <Chat travelDate={tomorrowWarsaw()} /> : <Login />;
}
