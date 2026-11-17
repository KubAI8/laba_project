import { tool } from "ai";
import { z } from "zod";
import { fetchedAt, getWarsawTime } from "./current-time.ts";
import { fetchJson } from "./fetch-json.ts";

// Open-Meteo, bez klucza. Dwa kroki:
// 1) geokodowanie: GET /v1/search?name=…&count=1&language=pl → { results?: [{ name, country, admin1, latitude, longitude }] }
//    (brak miasta = brak pola results),
// 2) prognoza: GET /v1/forecast?latitude&longitude&daily=…&timezone=auto&start_date&end_date
//    → { daily: { time: [...], weather_code: [...], ... } }; data poza zakresem → 400 { error, reason }.
const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const DAILY = [
  "weather_code",
  "temperature_2m_max",
  "temperature_2m_min",
  "precipitation_sum",
  "precipitation_probability_max",
  "wind_speed_10m_max",
] as const;

const geocodingSchema = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        country: z.string().optional(),
        admin1: z.string().optional(),
        latitude: z.number(),
        longitude: z.number(),
        country_code: z.string().optional(),
        timezone: z.string().optional(),
      }),
    )
    .optional(),
});

const dailyValues = z.array(z.number().nullable()).length(1);
const forecastSchema = z.object({
  daily: z.object({
    time: z.array(z.string()).length(1),
    weather_code: dailyValues,
    temperature_2m_max: dailyValues,
    temperature_2m_min: dailyValues,
    precipitation_sum: dailyValues,
    precipitation_probability_max: dailyValues,
    wind_speed_10m_max: dailyValues,
  }),
});

// Kody pogody WMO używane przez Open-Meteo → krótki opis po polsku.
const WEATHER_CODES: Record<number, string> = {
  0: "bezchmurnie",
  1: "przeważnie pogodnie",
  2: "częściowe zachmurzenie",
  3: "pochmurno",
  45: "mgła",
  48: "mgła osadzająca szadź",
  51: "słaba mżawka",
  53: "mżawka",
  55: "gęsta mżawka",
  56: "marznąca mżawka",
  57: "gęsta marznąca mżawka",
  61: "słaby deszcz",
  63: "deszcz",
  65: "ulewny deszcz",
  66: "marznący deszcz",
  67: "silny marznący deszcz",
  71: "słaby śnieg",
  73: "śnieg",
  75: "intensywny śnieg",
  77: "ziarna śniegu",
  80: "przelotny deszcz",
  81: "przelotne opady deszczu",
  82: "gwałtowne ulewy",
  85: "przelotny śnieg",
  86: "intensywny przelotny śnieg",
  95: "burza",
  96: "burza z gradem",
  99: "silna burza z gradem",
};

const OFFLINE = "Serwis pogody Open-Meteo nie odpowiada. Spróbuj ponownie za chwilę.";

export type Place = NonNullable<z.infer<typeof geocodingSchema>["results"]>[number];

// Geokodowanie osobno — asystent podróży bierze stąd też kod kraju i strefę czasową miasta.
export async function findPlace(city: string, fetchFn: typeof fetch = fetch): Promise<Place | { blad: string }> {
  const geo = await fetchJson(
    `${GEOCODING_URL}?${new URLSearchParams({ name: city, count: "1", language: "pl", format: "json" })}`,
    fetchFn,
  );
  if (!geo.ok) return { blad: geo.status === null ? OFFLINE : `Wyszukiwarka miast zwróciła błąd (${geo.status}).` };
  const place = geocodingSchema.safeParse(geo.data).data?.results?.[0];
  return place ?? { blad: `Nie znalazłem miasta „${city}”. Sprawdź pisownię albo podaj większe miasto w pobliżu.` };
}

export async function getWeather(
  city: string,
  date: string | undefined,
  fetchFn: typeof fetch = fetch,
  knownPlace?: Place,
) {
  const dzien = date ?? getWarsawTime().data;
  const base = { miasto: city, data: dzien };

  const place = knownPlace ?? (await findPlace(city, fetchFn));
  if ("blad" in place) return { ...base, blad: place.blad, pobrano: fetchedAt() };

  const params = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    daily: DAILY.join(","),
    timezone: "auto",
    start_date: dzien,
    end_date: dzien,
  });
  const forecast = await fetchJson(`${FORECAST_URL}?${params}`, fetchFn);
  if (!forecast.ok) {
    // 400 = data poza zakresem; Open-Meteo podaje go w polu reason („from 2026-08-15 to 2026-12-01”).
    const reason = String((forecast.data as { reason?: unknown } | undefined)?.reason ?? "");
    const range = reason.match(/from (\S+) to (\S+)/);
    const blad =
      forecast.status === null
        ? OFFLINE
        : forecast.status === 400
          ? `Brak prognozy na ${dzien}.` +
            (range ? ` Open-Meteo ma dane od ${range[1]} do ${range[2]}.` : " Prognoza sięga ok. 16 dni naprzód.")
          : `Serwis pogody zwrócił błąd (${forecast.status}).`;
    return { ...base, blad, pobrano: fetchedAt() };
  }
  const parsed = forecastSchema.safeParse(forecast.data);
  if (!parsed.success) return { ...base, blad: "Serwis pogody zwrócił dane w nieoczekiwanym formacie.", pobrano: fetchedAt() };

  const d = parsed.data.daily;
  const code = d.weather_code[0];
  return {
    miasto: place.name,
    region: [place.admin1, place.country].filter(Boolean).join(", "),
    data: d.time[0],
    opis: code === null ? null : (WEATHER_CODES[code] ?? `kod pogody ${code}`),
    temperaturaMinC: d.temperature_2m_min[0],
    temperaturaMaxC: d.temperature_2m_max[0],
    opadyMm: d.precipitation_sum[0],
    szansaOpadowProcent: d.precipitation_probability_max[0],
    wiatrMaxKmh: d.wind_speed_10m_max[0],
    zrodlo: "Open-Meteo (open-meteo.com)",
    pobrano: fetchedAt(),
  };
}

export const pogoda = tool({
  description:
    "Prognoza pogody na jeden dzień dla podanego miasta (dowolny kraj): opis, temperatura min/max, opady, szansa opadów, wiatr. " +
    "Użyj, gdy ktoś pyta o pogodę, temperaturę lub deszcz, np. przed spotkaniem na miejscu albo wyjazdem. " +
    "Działa od kilku miesięcy wstecz do ok. 16 dni naprzód. Dla „jutro” lub „w sobotę” najpierw ustal datę narzędziem czas albo dataZaDni. " +
    "Nie podawaj pogody z pamięci.",
  inputSchema: z.object({
    miasto: z.string().trim().min(2).max(100).describe("Nazwa miasta, np. Kraków, Berlin, Nowy Jork."),
    data: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .describe("Dzień prognozy w formacie RRRR-MM-DD; pomiń, gdy chodzi o dziś."),
  }),
  execute: async ({ miasto, data }) => getWeather(miasto, data),
});
