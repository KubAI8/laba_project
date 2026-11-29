import { LOGOUT_FLAG } from "../lib/access-status";
import { PALETTE_EVENT } from "../lib/palette";

// Akcje wspólne dla menu ⚙, przycisku „Nowa rozmowa” i palety poleceń.

// Prosi okno palety o otwarcie (zdarzenie na window), skąd by nie przyszło: z menu ⚙ albo wskazówki pod polem wpisywania.
export function openCommandPalette(): void {
  window.dispatchEvent(new Event(PALETTE_EVENT));
}

// Wylogowanie: serwer kasuje sesję, a przeładowanie pokazuje ekran logowania z pigułką „Wylogowano” (znacznik w sessionStorage).
export async function logout(): Promise<void> {
  await fetch("/api/logout", { method: "POST" });
  try {
    sessionStorage.setItem(LOGOUT_FLAG, "1");
  } catch {}
  window.location.reload();
}

// Nowa rozmowa = adres z nowym identyfikatorem: czat montuje się od nowa, a stara rozmowa zostaje w bazie.
export const newConversationHref = (): string => `/?c=${crypto.randomUUID()}`;
