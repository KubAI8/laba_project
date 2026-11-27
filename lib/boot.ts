// Sekwencja startu (NEXUS 2100): po wejściu do aplikacji przez ok. 3 s widać linie w stylu terminala z PRAWDZIWYMI danymi
// (liczba dokumentów w bazie wiedzy, stan profilu), a potem nakładka znika sama. Pokazuje się raz na sesję przeglądarki:
// kolejne wejścia w tej samej karcie ją pomijają, a ekran logowania czyści znacznik, więc po ponownym zalogowaniu wraca.
// Plik bez importów serwerowych — używają go i serwer (linie), i przeglądarka (stałe).

export const BOOT_KEY = "nexus-boot";
// Po tylu ms komponent zdejmuje znacznik z <html> (CSS chowa nakładkę wcześniej, własną animacją, więc to tylko sprzątanie).
export const BOOT_TOTAL_MS = 3000;

// Skrypt w <head> (wykonuje się przed pierwszym malowaniem, więc nakładka jest widoczna od razu, bez mignięcia czatu):
// oznacza <html> jako „pending”, gdy ta karta jeszcze nie widziała startu i ruch nie jest wyłączony (w systemie ani w ustawieniach
// strony: data-motion="off" ustawia wcześniejszy skrypt w <head>, MOTION_SCRIPT).
export const BOOT_SCRIPT = `(function(){try{var r=document.documentElement;if(matchMedia("(prefers-reduced-motion: reduce)").matches||r.getAttribute("data-motion")==="off"||sessionStorage.getItem(${JSON.stringify(BOOT_KEY)}))return;r.setAttribute("data-boot","pending")}catch(e){}})()`;

export type BootLine = { label: string; value: string; tone: "ok" | "warn" };
export type ProfileState = "loaded" | "empty" | "unavailable";
export type BootInfo = {
  // Liczba dokumentów w bazie wiedzy; null = baza nie odpowiedziała.
  documents: number | null;
  profile: ProfileState;
  name: string | null;
};

// 1 dokument, 2–4 dokumenty (poza 12–14), reszta dokumentów.
export function documentsLabel(count: number): string {
  const lastTwo = count % 100;
  const last = count % 10;
  const noun = count === 1 ? "dokument" : last >= 2 && last <= 4 && !(lastTwo >= 12 && lastTwo <= 14) ? "dokumenty" : "dokumentów";
  return `${count} ${noun}`;
}

export function profileState(profile: { name: string | null; preferences: Record<string, unknown>; unavailable?: boolean }): ProfileState {
  if (profile.unavailable) return "unavailable";
  return profile.name || Object.keys(profile.preferences).length > 0 ? "loaded" : "empty";
}

export function bootLines({ documents, profile, name }: BootInfo): BootLine[] {
  return [
    { label: "NEXUS", value: "ONLINE", tone: "ok" },
    {
      label: "PAMIĘĆ",
      value: documents === null ? "NIEDOSTĘPNA" : documents === 0 ? "PUSTA" : documentsLabel(documents),
      tone: documents === null || documents === 0 ? "warn" : "ok",
    },
    {
      label: "PROFIL",
      value: profile === "unavailable" ? "NIEDOSTĘPNY" : profile === "empty" ? "PUSTY" : name ? `WCZYTANY · ${name}` : "WCZYTANY",
      tone: profile === "loaded" ? "ok" : "warn",
    },
    { label: "AGENT", value: "GOTOWY", tone: "ok" },
  ];
}
