import { tool } from "ai";
import { z } from "zod";
import { getWarsawTime } from "./current-time.ts";

// Święta z publicznego API Nager.Date (bez klucza): GET /api/v3/PublicHolidays/{rok}/{kod kraju}.
// Odpowiedź: [{ date, localName, name, countryCode, global, counties, types }]; nieznany kraj → 404.
const NAGER_URL = "https://date.nager.at/api/v3/PublicHolidays";
const TIMEOUT_MS = 5000;

// Kraje, o które model może pytać — lista zamknięta, żeby nie wymyślił kodu, którego API nie zna.
export const COUNTRIES = {
  PL: "Polska",
  DE: "Niemcy",
  AT: "Austria",
  CH: "Szwajcaria",
  CZ: "Czechy",
  SK: "Słowacja",
  UA: "Ukraina",
  LT: "Litwa",
  GB: "Wielka Brytania",
  IE: "Irlandia",
  FR: "Francja",
  NL: "Holandia",
  BE: "Belgia",
  ES: "Hiszpania",
  IT: "Włochy",
  SE: "Szwecja",
  NO: "Norwegia",
  DK: "Dania",
  US: "Stany Zjednoczone",
} as const;
export type CountryCode = keyof typeof COUNTRIES;
const COUNTRY_CODES = Object.keys(COUNTRIES) as [CountryCode, ...CountryCode[]];

const holidaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  localName: z.string(),
  name: z.string(),
  global: z.boolean(),
  counties: z.array(z.string()).nullable(),
  types: z.array(z.string()),
});
export type Holiday = z.infer<typeof holidaySchema>;

// Cache: kraj+rok → lista świąt. Święta na dany rok się nie zmieniają, więc jedno zapytanie wystarczy
// na cały czas życia serwera. Trzymamy obietnicę (Promise), żeby dwa równoczesne pytania nie pobierały dwa razy.
const cache = new Map<string, Promise<Holiday[]>>();

async function fetchHolidays(country: CountryCode, year: number, fetchFn: typeof fetch): Promise<Holiday[]> {
  const response = await fetchFn(`${NAGER_URL}/${year}/${country}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Nager.Date HTTP ${response.status}`);
  return z.array(holidaySchema).parse(await response.json());
}

export function getHolidays(country: CountryCode, year: number, fetchFn: typeof fetch = fetch): Promise<Holiday[]> {
  const key = `${country}-${year}`;
  if (!cache.has(key)) {
    // Nieudane pobranie nie zostaje w cache — następne pytanie spróbuje ponownie.
    const pending = fetchHolidays(country, year, fetchFn).catch((error) => {
      cache.delete(key);
      throw error;
    });
    cache.set(key, pending);
  }
  return cache.get(key)!;
}

export function clearHolidayCache() {
  cache.clear();
}

// Daty jako „RRRR-MM-DD” w UTC: dni tygodnia i przesuwanie o dzień bez wpływu stref czasowych.
const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toIso = (date: Date) => date.toISOString().slice(0, 10);
const weekdayPl = (iso: string) =>
  new Intl.DateTimeFormat("pl-PL", { weekday: "long", timeZone: "UTC" }).format(toDate(iso));
const isWeekend = (iso: string) => [0, 6].includes(toDate(iso).getUTCDay());

// Dzień wolny w całym kraju: święto ogólnokrajowe („global”) typu Public. Regionalne nie blokują dnia roboczego.
const nationwideDayOff = (holidays: Holiday[], iso: string) =>
  holidays.find((h) => h.date === iso && h.global && h.types.includes("Public"));

// Najbliższy dzień roboczy od `iso` włącznie: przeskakuje weekendy i święta, także ciągiem
// (np. 24–26.12 + weekend) i przez Nowy Rok — wtedy dociąga święta następnego roku.
export async function nextWorkingDay(country: CountryCode, iso: string, fetchFn: typeof fetch = fetch): Promise<string> {
  let day = toDate(iso);
  for (let i = 0; i < 31; i++) {
    const current = toIso(day);
    const holidays = await getHolidays(country, day.getUTCFullYear(), fetchFn);
    if (!isWeekend(current) && !nationwideDayOff(holidays, current)) return current;
    day = new Date(day.getTime() + 86_400_000);
  }
  throw new Error("Nie znaleziono dnia roboczego w ciągu 31 dni.");
}

export async function checkDay(country: CountryCode, iso: string, fetchFn: typeof fetch = fetch) {
  const { data: dzis, godzina } = getWarsawTime();
  const pobrano = `${dzis} ${godzina}`;
  const base = { data: iso, kraj: country, nazwaKraju: COUNTRIES[country], dzienTygodnia: weekdayPl(iso) };
  try {
    const holidays = await getHolidays(country, toDate(iso).getUTCFullYear(), fetchFn);
    const dayOff = nationwideDayOff(holidays, iso);
    const regional = holidays.filter((h) => h.date === iso && !h.global);
    const weekend = isWeekend(iso);
    const working = !weekend && !dayOff;
    const next = working ? iso : await nextWorkingDay(country, iso, fetchFn);
    return {
      ...base,
      dzienRoboczy: working,
      powod: dayOff ? "święto" : weekend ? "weekend" : null,
      swieto: dayOff ? { nazwa: dayOff.localName, nazwaAngielska: dayOff.name } : null,
      // Święta tylko w części kraju (np. landy w Niemczech) — informacja, nie blokuje dnia roboczego.
      swietaRegionalne: regional.map((h) => ({ nazwa: h.localName, regiony: h.counties ?? [] })),
      najblizszyDzienRoboczy: { data: next, dzienTygodnia: weekdayPl(next) },
      zrodlo: "Nager.Date (date.nager.at)",
      pobrano,
    };
  } catch (error) {
    console.error("Błąd API świąt:", error);
    return { ...base, blad: "Nie udało się sprawdzić świąt — serwis Nager.Date nie odpowiada. Spróbuj za chwilę.", pobrano };
  }
}

export const swietaWKraju = tool({
  description:
    "Sprawdza w oficjalnym kalendarzu świąt, czy podana data jest dniem roboczym w danym kraju; " +
    "jeśli nie (weekend albo święto ogólnokrajowe), podaje nazwę święta i najbliższy dzień roboczy. " +
    "Użyj, gdy pytanie dotyczy dnia roboczego lub święta albo gdy proponujesz klientowi termin spotkania lub płatności, " +
    "zwłaszcza klientom z zagranicy. Nie używaj, gdy pytanie dotyczy tylko daty lub dnia tygodnia — to robi dataZaDni. " +
    "Nie odpowiadaj o świętach z pamięci — kalendarze się zmieniają (np. Wigilia jest w Polsce dniem wolnym od 2025 r.). " +
    "Gdy data jest podana jako „za N dni”, najpierw użyj dataZaDni, a jej wynik przekaż tutaj.",
  inputSchema: z.object({
    data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("Data w formacie RRRR-MM-DD."),
    kraj: z.enum(COUNTRY_CODES).describe("Kod kraju klienta (ISO 3166-1), np. PL, DE, UA. Domyślnie PL dla klientów z Polski."),
  }),
  execute: async ({ data, kraj }) => checkDay(kraj, data),
});
