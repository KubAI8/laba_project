import { randomUUID } from "node:crypto";
import type { UIMessage } from "ai";
import { getUser } from "../lib/auth/user";
import { getUserDb } from "../lib/auth/user-db";
import { tomorrowWarsaw } from "../lib/travel";
import { isConversationId, loadConversationView, loadLastConversation } from "../lib/conversations";
import { getSupabase } from "../lib/supabase";
import { loadProfile } from "../lib/profile";
import { answersFrom, onboardingFor } from "../lib/onboarding";
import { countDocuments as countStoredDocuments } from "../lib/knowledge";
import { bootLines, profileState } from "../lib/boot";
import Chat from "./chat-lazy";
import Landing from "./landing/landing";
import { META } from "../lib/landing";

async function countDocuments(supabase: ReturnType<typeof getSupabase>): Promise<number | null> {
  if (!supabase) return null;
  try {
    const result = await countStoredDocuments(supabase);
    return result.ok ? result.count : null;
  } catch {
    return null;
  }
}

// Tytuł i opis: niezalogowany widzi stronę powitalną produktu, zalogowany czat z dotychczasowym tytułem z layoutu („Agent”).
export async function generateMetadata() {
  return (await getUser()) ? {} : { title: META.title, description: META.description };
}

// Komponent serwerowy: decyzję „czat czy strona powitalna” podejmuje serwer, nie przeglądarka.
// Niezalogowany dostaje stronę powitalną ZANIM cokolwiek zostanie odczytane z bazy (strona nie czyta bazy i nie woła modelu).
// ?c=<id> otwiera wskazaną rozmowę (z /history); bez niego wraca ostatnia.
export default async function Home({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  if (!(await getUser())) return <Landing />;

  const requested = (await searchParams).c;
  let conversationId: string | undefined;
  let messages: UIMessage[] = [];
  // Agent może jeszcze odpowiadać w tle na ostatnie pytanie tej rozmowy — wtedy czat pokazuje je i czeka na wynik.
  let running = false;
  let pendingText: string | null = null;
  let loadFailed = false;

  // Odczyt z bazy dopiero po sprawdzeniu sesji. Brak bazy albo błąd = pusty czat, bez wywrotki strony.
  // Dwa klienty: rozmowy i profil czyta klient ZALOGOWANEJ OSOBY (userDb: baza oddaje tylko jej wiersze, RLS), a bazę wiedzy, wspólną
  // dla wszystkich, klient serwera z kluczem secret (supabase).
  const userDb = await getUserDb();
  const supabase = getSupabase();
  // Imię z profilu do powitania — czytane równolegle z rozmową, a błąd odczytu to po prostu brak imienia.
  const profilePromise = loadProfile(userDb);
  // Liczba dokumentów do sekwencji startu: brak bazy albo błąd = null („NIEDOSTĘPNA”), nigdy wywrotka strony.
  const documentsPromise = countDocuments(supabase);
  try {
    if (isConversationId(requested)) {
      // Id spoza bazy (albo cudze id) to po prostu nowa rozmowa (tak działa „Nowa rozmowa”): pusta, dopóki nic nie wyślesz.
      conversationId = requested;
      if (userDb) ({ messages, running, pendingText } = await loadConversationView(userDb, requested));
    } else if (userDb) {
      const last = await loadLastConversation(userDb);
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
  // Odprawa załogi: dwa pytania na pierwsze wejście. Pokazują się, dopóki profil TEJ osoby nie ma odpowiedzi (i tylko wtedy), więc po
  // odpowiedzi agent już nie pyta. Decyduje serwer z profilu zalogowanej osoby, a nie przeglądarka.
  const onboardingSteps = onboardingFor(profile);
  const onboarding = onboardingSteps ? { steps: onboardingSteps, answers: answersFrom(profile.preferences) } : null;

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
      onboarding={onboarding}
      bootLines={lines}
    />
  );
}
