// Historia rozmów jako oś czasu (NEXUS 2100): rozmowy pogrupowane po dniach (strefa Warszawy), z etykietą dnia („Dziś”, „Wczoraj”,
// „pon., 24 lis”), godziną i rozmiarem węzła zależnym od liczby wiadomości. Czyste funkcje — daty liczy serwer, więc HTML jest taki sam
// przy hydratacji. Rysuje to app/history/page.tsx.
const TZ = "Europe/Warsaw";

const dayFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const labelFormat = new Intl.DateTimeFormat("pl-PL", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });
const labelWithYearFormat = new Intl.DateTimeFormat("pl-PL", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric" });
const timeFormat = new Intl.DateTimeFormat("pl-PL", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });

// Dzień kalendarzowy w Warszawie jako „RRRR-MM-DD” (szwedzki układ daje taki zapis).
export const dayKey = (value: string | Date): string => dayFormat.format(new Date(value));

// Godzina w Warszawie, np. „16:06”.
export const timeLabel = (value: string | Date): string => timeFormat.format(new Date(value));

// Przesunięcie dnia o `days` na kalendarzu (bez zależności od zmiany czasu: liczymy na datach UTC).
function shiftDay(key: string, days: number): string {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

// „Dziś”, „Wczoraj”, a dalej dzień tygodnia z datą; w innym roku niż dzisiaj także z rokiem.
export function dayLabel(key: string, todayKey: string): string {
  if (key === todayKey) return "Dziś";
  if (key === shiftDay(todayKey, -1)) return "Wczoraj";
  const [year, month, day] = key.split("-").map(Number);
  const noon = new Date(Date.UTC(year, month - 1, day, 12)); // południe UTC to ten sam dzień w Warszawie przez cały rok
  return (key.slice(0, 4) === todayKey.slice(0, 4) ? labelFormat : labelWithYearFormat).format(noon);
}

export type DayGroup<T> = { key: string; label: string; items: T[] };

// Rozmowy pogrupowane po dniach, w kolejności pierwszego pojawienia się (lista z bazy jest od najnowszej, więc dni też).
export function groupByDay<T extends { lastMessageAt: string }>(items: T[], now: Date): DayGroup<T>[] {
  const today = dayKey(now);
  const groups = new Map<string, DayGroup<T>>();
  for (const item of items) {
    const key = dayKey(item.lastMessageAt);
    const group = groups.get(key) ?? { key, label: dayLabel(key, today), items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups.values()];
}

// Rozmiar węzła w px: im dłuższa rozmowa, tym większy (8 przy kilku wiadomościach, do 16 przy dwudziestu czterech i więcej).
export const nodeSize = (messageCount: number): number => Math.min(16, 8 + Math.floor(Math.max(0, messageCount) / 6) * 2);
