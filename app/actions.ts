import { PALETTE_EVENT } from "../lib/palette";

// Akcje wspólne dla menu ⚙, przycisku „Nowa rozmowa” i palety poleceń.

// Prosi okno palety o otwarcie (zdarzenie na window), skąd by nie przyszło: z menu ⚙ albo wskazówki pod polem wpisywania.
export function openCommandPalette(): void {
  window.dispatchEvent(new Event(PALETTE_EVENT));
}

// Wylogowanie: serwer kasuje sesję, a przeładowanie pokazuje ekran logowania.
export async function logout(): Promise<void> {
  await fetch("/api/logout", { method: "POST" });
  window.location.reload();
}

// Nowa rozmowa = adres z nowym identyfikatorem: czat montuje się od nowa, a stara rozmowa zostaje w bazie.
export const newConversationHref = (): string => `/?c=${crypto.randomUUID()}`;
