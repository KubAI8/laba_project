// Czas polski niezależnie od strefy serwera (Vercel działa w UTC).
const ZONE = "Europe/Warsaw";

const parts = new Intl.DateTimeFormat("en-US", {
  timeZone: ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
  hourCycle: "h23",
});

// Godzina „z polskiego zegara” zapisana tak, jakby to był UTC — żeby dało się na niej liczyć.
function wallClock(time: number): number {
  const p = Object.fromEntries(parts.formatToParts(time).map((part) => [part.type, Number(part.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

// Chwila, w której zaczął się w Polsce dzień zawierający `now`. Przesunięcie bierzemy z okolic północy, nie z „teraz”,
// więc dni zmiany czasu (23 i 25 godzin) liczą się dobrze.
export function warsawMidnight(now: number): number {
  const today = new Date(wallClock(now));
  const midnight = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return midnight - (wallClock(midnight) - midnight);
}

// 36 godzin po północy to zawsze następny dzień.
export const nextWarsawMidnight = (now: number) => warsawMidnight(warsawMidnight(now) + 36 * 60 * 60 * 1000);

// Ile zostało do polskiej północy, czyli do odnowienia dziennego limitu. Ten sam tekst w odmowie i w panelu.
export function untilReset(now: number): { minutes: number; text: string } {
  const minutes = Math.max(1, Math.ceil((nextWarsawMidnight(now) - now) / 60_000));
  return { minutes, text: `${Math.floor(minutes / 60)} godz. ${minutes % 60} min` };
}

const readable = new Intl.DateTimeFormat("pl-PL", { timeZone: ZONE, dateStyle: "short", timeStyle: "medium" });
export const formatWarsaw = (iso: string) => readable.format(new Date(iso));

// Krótko, bez sekund i strefy: „14.12.2026, 09:57” (listy, w których strefa i tak jest zawsze polska).
const compact = new Intl.DateTimeFormat("pl-PL", { timeZone: ZONE, dateStyle: "short", timeStyle: "short" });
export const formatWarsawShort = (iso: string) => compact.format(new Date(iso));
