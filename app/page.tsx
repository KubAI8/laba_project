import { randomUUID } from "node:crypto";
import type { UIMessage } from "ai";
import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "../lib/session";
import { tomorrowWarsaw } from "../lib/travel";
import { isConversationId, loadConversationView, loadLastConversation } from "../lib/conversations";
import { getSupabase } from "../lib/supabase";
import { loadProfile } from "../lib/profile";
import { countDocuments as countStoredDocuments } from "../lib/knowledge";
import { bootLines, profileState } from "../lib/boot";
import Chat from "./chat";
import Login from "./login";

async function countDocuments(supabase: ReturnType<typeof getSupabase>): Promise<number | null> {
  if (!supabase) return null;
  try {
    const result = await countStoredDocuments(supabase);
    return result.ok ? result.count : null;
  } catch {
    return null;
  }
}

// Komponent serwerowy: decyzję „czat czy hasło” podejmuje serwer, nie przeglądarka.
// ?c=<id> otwiera wskazaną rozmowę (z /history); bez niego wraca ostatnia.
export default async function Home({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const cookieStore = await cookies();
  const loggedIn = isValidSession(cookieStore.get(SESSION_COOKIE)?.value);
  if (!loggedIn) return <Login />;

  const requested = (await searchParams).c;
  let conversationId: string | undefined;
  let messages: UIMessage[] = [];
  // Agent może jeszcze odpowiadać w tle na ostatnie pytanie tej rozmowy — wtedy czat pokazuje je i czeka na wynik.
  let running = false;
  let pendingText: string | null = null;
  let loadFailed = false;

  // Odczyt z bazy dopiero po sprawdzeniu sesji. Brak bazy albo błąd = pusty czat, bez wywrotki strony.
  const supabase = getSupabase();
  // Imię z profilu do powitania — czytane równolegle z rozmową, a błąd odczytu to po prostu brak imienia.
  const profilePromise = loadProfile(supabase);
  // Liczba dokumentów do sekwencji startu: brak bazy albo błąd = null („NIEDOSTĘPNA”), nigdy wywrotka strony.
  const documentsPromise = countDocuments(supabase);
  try {
    if (isConversationId(requested)) {
      // Id spoza bazy to po prostu nowa rozmowa (tak działa „Nowa rozmowa”): pusta, dopóki nic nie wyślesz.
      conversationId = requested;
      if (supabase) ({ messages, running, pendingText } = await loadConversationView(supabase, requested));
    } else if (supabase) {
      const last = await loadLastConversation(supabase);
      conversationId = last?.id;
      messages = last?.messages ?? [];
    }
  } catch (error) {
    // warn, nie error: czat działa dalej (bez zapisanej rozmowy), a console.error pokazuje czerwoną nakładkę w trybie dev.
    console.warn("Nie udało się wczytać rozmowy:", error);
    loadFailed = true;
  }
  conversationId ??= randomUUID();
  const profile = await profilePromise;
  const profileName = profile.name;
  const lines = bootLines({ documents: await documentsPromise, profile: profileState(profile), name: profileName });

  // Domyślna data podróży z serwera — bez rozjazdu dat przy hydratacji.
  // key: przejście na inną rozmowę montuje czat od nowa, więc nic ze starej nie zostaje w stanie.
  return (
    <Chat
      key={conversationId}
      travelDate={tomorrowWarsaw()}
      conversationId={conversationId}
      initialMessages={messages}
      running={running}
      pendingText={pendingText}
      loadFailed={loadFailed}
      profileName={profileName}
      bootLines={lines}
    />
  );
}
