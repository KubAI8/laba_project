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

const readable = new Intl.DateTimeFormat("pl-PL", { timeZone: ZONE, dateStyle: "short", timeStyle: "medium" });
export const formatWarsaw = (iso: string) => readable.format(new Date(iso));
