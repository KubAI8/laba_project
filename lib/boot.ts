// Sekwencja startu (NEXUS 2100): po wejściu do aplikacji przez ok. 5 s (najpierw pusty ekran, potem linie jedna po drugiej) widać linie w stylu terminala z PRAWDZIWYMI danymi
// (liczba dokumentów w bazie wiedzy, stan profilu), a potem nakładka znika sama. Pokazuje się raz na sesję przeglądarki:
// kolejne wejścia w tej samej karcie ją pomijają, a ekran logowania czyści znacznik, więc po ponownym zalogowaniu wraca.
// Plik bez importów serwerowych — używają go i serwer (linie), i przeglądarka (stałe).

export const BOOT_KEY = "nexus-boot";
// Po tylu ms komponent zdejmuje znacznik z <html>. Z ruchem CSS chowa nakładkę wcześniej własną animacją (to tylko sprzątanie),
// a bez ruchu (ustawienie strony albo system) animacji nie ma, więc to komponent kończy start — po krótszym czasie.
export const BOOT_TOTAL_MS = 5600;
// Start bez ruchu: te same dane, od razu i statycznie, na tyle długo, żeby dało się je przeczytać.
export const BOOT_STATIC_MS = 1500;

// Skrypt w <head> (wykonuje się przed pierwszym malowaniem, więc nakładka jest widoczna od razu, bez mignięcia czatu):
// oznacza <html> jako „pending”, gdy ta karta jeszcze nie widziała startu. Ruch NIE wpływa na to, czy start się pokaże — to dane
// (liczba dokumentów, stan profilu), a nie ozdoba; wyłączony ruch (system albo ustawienia) zmienia tylko to, że jest statyczny.
export const BOOT_SCRIPT = `(function(){try{if(sessionStorage.getItem(${JSON.stringify(BOOT_KEY)}))return;document.documentElement.setAttribute("data-boot","pending")}catch(e){}})()`;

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
