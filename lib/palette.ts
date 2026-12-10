// Paleta poleceń (NEXUS 2100, Cmd/Ctrl + K): lista poleceń i rozmów, szukanie i wybór klawiaturą. Czyste funkcje — okno i akcje (przejście,
// zmiana motywu, wylogowanie) obsługuje app/command-palette.tsx. Polskie znaki nie przeszkadzają w szukaniu („zmien” znajdzie „Zmień”).
import type { SidebarItem } from "./sidebar.ts";

// Co robi polecenie — jako dane, żeby dało się je testować bez przeglądarki.
export type PaletteAction =
  | { kind: "navigate"; href: string }
  | { kind: "new-conversation" }
  | { kind: "theme" }
  | { kind: "motion" }
  | { kind: "logout" };

export type PaletteGroup = "Nawigacja" | "Ustawienia" | "Rozmowy";

export type PaletteItem = {
  id: string;
  group: PaletteGroup;
  label: string;
  sigil: string;
  action: PaletteAction;
  // Krótka podpowiedź po prawej (domyślnie nazwa grupy).
  hint?: string;
  // Dodatkowe słowa, po których też można znaleźć polecenie (nie są wyświetlane).
  keywords?: string;
};

// Zdarzenie, którym menu ⚙ i wskazówka pod polem wpisywania proszą okno palety o otwarcie (okno nasłuchuje na window).
export const PALETTE_EVENT = "nexus:palette";

// Napis skrótu zależny od systemu: Cmd + K na Macu (i iOS), Ctrl + K gdzie indziej. Sam skrót reaguje na oba klawisze na każdym systemie.
export const shortcutLabel = (platform: string): string => (/Mac|iPhone|iPad/.test(platform) ? "⌘K" : "Ctrl K");

// Drugi skrót: sam „/” (jak na GitHubie czy w Slacku) — taki sam na każdym systemie i bez konfliktu z własnym Ctrl + K przeglądarki.
// Działa tylko wtedy, gdy nie piszesz w żadnym polu i nie trzymasz klawisza modyfikującego (inaczej „/” trafiłby do tekstu).
const EDITABLE_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);
export function isSlashShortcut(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  target: { tagName?: string; isContentEditable?: boolean } | null;
}): boolean {
  if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return false;
  const target = event.target;
  return !(target && (EDITABLE_TAGS.has(target.tagName ?? "") || target.isContentEditable));
}

export const MAX_RESULTS = 10;
// Przy pustym polu pokazujemy tylko tyle ostatnich rozmów (pełna lista jest w Historii i pod szukaniem).
export const RECENT_CONVERSATIONS = 5;

export const BASE_ITEMS: PaletteItem[] = [
  { id: "new-conversation", group: "Nawigacja", label: "Nowa rozmowa", sigil: "+", action: { kind: "new-conversation" }, keywords: "start pusta czat zacznij" },
  { id: "chat", group: "Nawigacja", label: "Czat", sigil: "◈", action: { kind: "navigate", href: "/" }, hint: "ostatnia rozmowa", keywords: "agent rozmowa" },
  { id: "history", group: "Nawigacja", label: "Historia rozmów", sigil: "◷", action: { kind: "navigate", href: "/history" }, keywords: "zapisane archiwum" },
  { id: "knowledge", group: "Nawigacja", label: "Baza wiedzy", sigil: "▤", action: { kind: "navigate", href: "/upload" }, keywords: "dokumenty import pliki wgraj" },
  { id: "triage", group: "Nawigacja", label: "Triage", sigil: "☰", action: { kind: "navigate", href: "/email-triage" }, keywords: "maile poczta sortuj" },
  { id: "missions", group: "Nawigacja", label: "Misje", sigil: "◎", action: { kind: "navigate", href: "/misje" }, keywords: "raport zadanie agent" },
  { id: "briefings", group: "Nawigacja", label: "Briefingi", sigil: "☼", action: { kind: "navigate", href: "/briefings" }, keywords: "poranna odprawa webhook raporty" },
  { id: "profile", group: "Nawigacja", label: "Profil", sigil: "◎", action: { kind: "navigate", href: "/profile" }, keywords: "pamięć imię preferencje" },
  { id: "theme", group: "Ustawienia", label: "Zmień motyw", sigil: "◐", action: { kind: "theme" }, hint: "Auto → Jasny → Ciemny", keywords: "jasny ciemny kolory wyglad" },
  { id: "motion", group: "Ustawienia", label: "Włącz lub wyłącz ruch", sigil: "≋", action: { kind: "motion" }, hint: "tło i animacje", keywords: "animacje tlo zamul wydajnosc" },
  { id: "logout", group: "Ustawienia", label: "Wyloguj", sigil: "⇥", action: { kind: "logout" }, keywords: "wyjdz zakoncz sesja" },
];

export function conversationItems(conversations: SidebarItem[]): PaletteItem[] {
  return conversations.map((conversation) => ({
    id: `chat-${conversation.id}`,
    group: "Rozmowy" as const,
    label: conversation.title,
    sigil: "◌",
    hint: conversation.meta,
    action: { kind: "navigate" as const, href: `/?c=${conversation.id}` },
  }));
}

// Bez polskich znaków i wielkich liter („ł” nie rozkłada się przy normalizacji, więc osobno).
export const normalize = (text: string): string =>
  text
    .replace(/ł/g, "l")
    .replace(/Ł/g, "L")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

// Punkty dopasowania wszystkich słów zapytania (0 = któreś słowa brak). Początek nazwy > początek słowa w nazwie > słowo gdziekolwiek
// (także w słowach kluczowych).
function score(item: PaletteItem, tokens: string[]): number {
  const label = normalize(item.label);
  const words = label.split(/[^a-z0-9]+/).filter(Boolean);
  const haystack = `${label} ${normalize(item.keywords ?? "")}`;
  let total = 0;
  for (const token of tokens) {
    if (label.startsWith(token)) total += 4;
    else if (words.some((word) => word.startsWith(token))) total += 3;
    else if (haystack.includes(token)) total += 1;
    else return 0;
  }
  return total;
}

// Lista do wyświetlenia: bez zapytania polecenia i kilka ostatnich rozmów; z zapytaniem wszystko pasujące, najlepsze pierwsze
// (przy remisie kolejność z listy), maksymalnie MAX_RESULTS.
export function paletteItems(conversations: SidebarItem[], query: string): PaletteItem[] {
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  const chats = conversationItems(conversations);
  if (tokens.length === 0) return [...BASE_ITEMS, ...chats.slice(0, RECENT_CONVERSATIONS)];
  return [...BASE_ITEMS, ...chats]
    .map((item, index) => ({ item, index, points: score(item, tokens) }))
    .filter(({ points }) => points > 0)
    .sort((a, b) => b.points - a.points || a.index - b.index)
    .slice(0, MAX_RESULTS)
    .map(({ item }) => item);
}

// Strzałki: przesunięcie zaznaczenia w kółko (z ostatniego na pierwszy i odwrotnie).
export function moveIndex(current: number, delta: number, length: number): number {
  return length === 0 ? 0 : (((current + delta) % length) + length) % length;
}
