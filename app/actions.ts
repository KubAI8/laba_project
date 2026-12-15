import { LOGOUT_FLAG } from "../lib/access-status";
import { PALETTE_EVENT } from "../lib/palette";

// Akcje wspólne dla menu ⚙, przycisku „Nowa rozmowa” i palety poleceń.

// Prosi okno palety o otwarcie (zdarzenie na window), skąd by nie przyszło: z menu ⚙ albo wskazówki pod polem wpisywania.
export function openCommandPalette(): void {
  window.dispatchEvent(new Event(PALETTE_EVENT));
}

// Wylogowanie: signOut kasuje sesję (ciasteczka) i unieważnia ją w Supabase. Twarde przejście na /login (goToLogin) wyrzuca z pamięci
// przeglądarki rozmowę, historię i profil, a replace usuwa chronioną stronę z listy „Wstecz”.
// Znacznik w sessionStorage mówi ekranowi logowania, że wylogowanie było świadome („Wylogowano”).
export async function logout(): Promise<void> {
  try {
    sessionStorage.setItem(LOGOUT_FLAG, "1");
  } catch {}
  // Biblioteka Supabase (ok. 100 KB) ładuje się dopiero tu, przy wylogowaniu, a nie razem ze stroną (Lighthouse: „Reduce unused JavaScript”).
  const { createClient, goToLogin } = await import("../lib/auth/client");
  try {
    await createClient().auth.signOut();
  } finally {
    goToLogin();
  }
}

// Nowa rozmowa = adres z nowym identyfikatorem: czat montuje się od nowa, a stara rozmowa zostaje w bazie.
export const newConversationHref = (): string => `/?c=${crypto.randomUUID()}`;
