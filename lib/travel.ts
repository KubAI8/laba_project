import { addDaysWarsaw, fetchedAt, getTimeInZone, utcOffset } from "./current-time.ts";
import { listHolidays } from "./holidays.ts";
import { getNbpRate } from "./nbp-rates.ts";
import { getWeather, type Place } from "./weather.ts";
import { getWikiSummary } from "./wikipedia.ts";
import { SOURCE_TIMEOUT_MESSAGE, TOOL_TIMEOUT_MS, withTimeout } from "./agent-limits.ts";
import { plural } from "./run-stats.ts";
import { cardBase, missingCard, type CardId, type TravelCard } from "./travel-cards.ts";

// Asystent podróży: pięć kart z tych samych funkcji, z których korzystają narzędzia agenta.
// Kolejność: najpierw geokodowanie (daje kraj i strefę czasową), potem pięć źródeł równolegle.

// Waluta kraju docelowego (kod ISO kraju → kod waluty). Lista zamknięta: kraje, do których
// najczęściej się jeździ, i waluty z tabeli A NBP. Brak kraju na liście = czytelny błąd na karcie.
const EURO = ["AT", "BE", "HR", "CY", "EE", "FI", "FR", "DE", "GR", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PT", "SK", "SI", "ES", "MC", "SM", "VA", "AD", "ME", "XK"];
export const COUNTRY_CURRENCY: Record<string, string> = {
  ...Object.fromEntries(EURO.map((code) => [code, "EUR"])),
  PL: "PLN",
  US: "USD",
  GB: "GBP",
  CH: "CHF",
  CZ: "CZK",
  HU: "HUF",
  SE: "SEK",
  NO: "NOK",
  DK: "DKK",
  IS: "ISK",
  RO: "RON",
  BG: "BGN",
  UA: "UAH",
  TR: "TRY",
  JP: "JPY",
  CN: "CNY",
  KR: "KRW",
  IN: "INR",
  TH: "THB",
  ID: "IDR",
  MY: "MYR",
  PH: "PHP",
  SG: "SGD",
  HK: "HKD",
  AU: "AUD",
  NZ: "NZD",
  CA: "CAD",
  MX: "MXN",
  BR: "BRL",
  CL: "CLP",
  ZA: "ZAR",
  IL: "ILS",
  AE: "AED",
  GE: "GEL",
  MD: "MDL",
  RS: "RSD",
  BA: "BAM",
  MK: "MKD",
  AL: "ALL",
  EG: "EGP",
  MA: "MAD",
  TN: "TND",
  VN: "VND",
};

const pl = (n: number, digits = 1) => n.toLocaleString("pl-PL", { maximumFractionDigits: digits });
const DAY_MS = 86_400_000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

// Pierwsze dwa zdania streszczenia. Kropka po skrócie („m.in.”, „ok.”) nie kończy zdania,
// bo zdanie zaczyna się dopiero po kropce, spacji i wielkiej literze.
export function firstSentences(text: string, count = 2) {
  const sentences = text.replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+(?=[A-ZĄĆĘŁŃÓŚŹŻ„"0-9])/);
  return sentences.slice(0, count).join(" ");
}

// Przesunięcie strefy względem UTC w minutach, np. „GMT+5:30” → 330.
function offsetMinutes(timeZone: string, now: Date) {
  const match = utcOffset(timeZone, now)?.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  if (!match) return 0;
  const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0);
  return match[1] === "-" ? -minutes : minutes;
}

export function timeDifference(timeZone: string, now: Date = new Date()) {
  const diff = (offsetMinutes(timeZone, now) - offsetMinutes("Europe/Warsaw", now)) / 60;
  if (diff === 0) return "ten sam czas co w Polsce";
  return `${diff > 0 ? "+" : "−"}${pl(Math.abs(diff))} h względem Polski`;
}

async function weatherCard(place: Place, date: string, fetchFn: typeof fetch): Promise<TravelCard> {
  const w = await getWeather(place.name, date, fetchFn, place);
  const base = cardBase("pogoda", w.pobrano);
  if ("blad" in w) return { ...base, blad: w.blad! };
  // Bez temperatury nie ma czego pokazać — nie wstawiamy zera ani „NaN”.
  if (w.temperaturaMinC === null || w.temperaturaMaxC === null) return { ...base, blad: "Prognoza nie zawiera temperatury." };
  const details = [
    w.opis,
    w.opadyMm !== null ? `opady ${pl(w.opadyMm)} mm${w.szansaOpadowProcent !== null ? ` (szansa ${w.szansaOpadowProcent}%)` : ""}` : null,
    w.wiatrMaxKmh !== null ? `wiatr do ${pl(w.wiatrMaxKmh, 0)} km/h` : null,
  ].filter((line): line is string => Boolean(line));
  return { ...base, wartosc: `${pl(w.temperaturaMinC)}…${pl(w.temperaturaMaxC)} °C`, szczegoly: details };
}

async function currencyCard(countryCode: string | undefined, fetchFn: typeof fetch): Promise<TravelCard> {
  const base = cardBase("waluty", fetchedAt());  const code = countryCode ? COUNTRY_CURRENCY[countryCode] : undefined;
  if (!code) return { ...base, blad: `Nie znam waluty kraju ${countryCode ?? "docelowego"}.` };
  if (code === "PLN") return { ...base, wartosc: "1 PLN = 1 PLN", szczegoly: ["złoty — ta sama waluta co w domu"] };
  const rate = await getNbpRate(code, fetchFn);
  if ("blad" in rate) return { ...base, pobrano: rate.pobrano, blad: rate.blad };
  return {
    ...base,
    pobrano: rate.pobrano,
    // Tanie waluty (jen, forint) czytelniej za 100 jednostek: „100 JPY = 2,51 PLN” zamiast „1 JPY = 0,0251 PLN”.
    wartosc:
      rate.kursSredniPLN < 0.1
        ? `100 ${rate.waluta} = ${pl(rate.kursSredniPLN * 100, 2)} PLN`
        : `1 ${rate.waluta} = ${pl(rate.kursSredniPLN, 4)} PLN`,
    szczegoly: [rate.nazwa, `kurs średni z ${rate.dataTabeliNBP}`],
  };
}

// Nazwa lokalna, gdy da się ją przeczytać (alfabet łaciński); „勤労感謝の日” → „Labour Thanksgiving Day”.
export const readableName = (local: string, english: string) => (/^[\p{Script=Latin}\p{N}\p{P}\p{Zs}]+$/u.test(local) ? local : english);

async function holidaysCard(countryCode: string | undefined, date: string, fetchFn: typeof fetch): Promise<TravelCard> {
  const base = cardBase("swieta", fetchedAt());
  if (!countryCode) return { ...base, blad: "Nie znam kraju docelowego." };
  // Najbliższe od dnia wyjazdu — pod koniec roku sięgamy też do następnego.
  const year = Number(date.slice(0, 4));
  const current = await listHolidays(countryCode, year, fetchFn);
  if ("blad" in current) return { ...base, pobrano: current.pobrano, blad: current.blad! };
  let upcoming = current.dniWolne.filter((day) => day.data >= date).slice(0, 3);
  // Następny rok tylko wtedy, gdy w bieżącym zostało mniej niż 3 dni wolne (zwykle w grudniu).
  if (upcoming.length < 3) {
    const next = await listHolidays(countryCode, year + 1, fetchFn);
    if (!("blad" in next)) upcoming = [...upcoming, ...next.dniWolne].slice(0, 3);
  }
  if (upcoming.length === 0) return { ...base, pobrano: current.pobrano, blad: "Brak danych o najbliższych dniach wolnych." };
  const days = daysBetween(date, upcoming[0].data);
  return {
    ...base,
    pobrano: current.pobrano,
    wartosc: days === 0 ? "w dniu przyjazdu" : `za ${days} ${plural(days, ["dzień", "dni", "dni"])}`,
    szczegoly: upcoming.map(
      (day) => `${day.data.slice(8, 10)}.${day.data.slice(5, 7)} (${day.dzienTygodnia}) — ${readableName(day.nazwa, day.nazwaAngielska)}`,
    ),
  };
}

async function wikipediaCard(place: Place, fetchFn: typeof fetch): Promise<TravelCard> {
  const wiki = await getWikiSummary(place.name, fetchFn);
  const base = cardBase("wikipedia", wiki.pobrano);
  if ("blad" in wiki) return { ...base, blad: wiki.blad! };
  return { ...base, wartosc: wiki.tytul, szczegoly: [firstSentences(wiki.streszczenie)], link: wiki.link };
}

function timeCard(place: Place, now: Date): TravelCard {
  const base = cardBase("czas", fetchedAt());
  if (!place.timezone) return { ...base, blad: "Nie znam strefy czasowej tego miasta." };
  const local = getTimeInZone(place.timezone, now);
  if ("blad" in local) return { ...base, blad: local.blad };
  return {
    ...base,
    wartosc: local.godzina,
    szczegoly: [`${local.dzienTygodnia}, ${local.przesuniecieUTC}`, timeDifference(place.timezone, now)],
  };
}

// Jedna karta = jedno źródło, odizolowane od reszty: własny limit czasu i własny wyjątek.
// Wolne lub zepsute źródło daje kartę z polem "blad" — nigdy dane zastępcze.
export async function safeCard(id: CardId, run: () => Promise<TravelCard>, timeoutMs = TOOL_TIMEOUT_MS): Promise<TravelCard> {
  try {
    return await withTimeout(run, timeoutMs, () => missingCard(id, SOURCE_TIMEOUT_MESSAGE, fetchedAt()));
  } catch (error) {
    console.error(`Karta ${id}:`, error);
    return missingCard(id, "Źródło zwróciło nieoczekiwany błąd.", fetchedAt());
  }
}

// Pięć niezależnych obietnic — trasa API wysyła każdą kartę, gdy tylko będzie gotowa.
export function travelCardTasks(
  place: Place,
  date: string,
  { fetchFn = fetch, now = new Date() }: { fetchFn?: typeof fetch; now?: Date } = {},
): Promise<TravelCard>[] {
  return [
    safeCard("pogoda", () => weatherCard(place, date, fetchFn)),
    safeCard("waluty", () => currencyCard(place.country_code, fetchFn)),
    safeCard("swieta", () => holidaysCard(place.country_code, date, fetchFn)),
    safeCard("wikipedia", () => wikipediaCard(place, fetchFn)),
    safeCard("czas", async () => timeCard(place, now)),
  ];
}

export const placeSummary = (place: Place, date: string) => ({
  miasto: place.name,
  kraj: place.country ?? place.country_code ?? "",
  data: date,
});

// Domyślna data w formularzu: jutro w Polsce.
export const tomorrowWarsaw = (now: Date = new Date()) => addDaysWarsaw(1, now).data;
