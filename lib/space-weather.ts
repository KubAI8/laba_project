import { tool } from "ai";
import { z } from "zod";
import { fetchedAt } from "./current-time.ts";
import { fetchJson } from "./fetch-json.ts";

// NOAA SWPC (amerykańska służba pogody kosmicznej), bez klucza:
// GET /products/noaa-planetary-k-index-forecast.json → [{ time_tag, kp, observed, noaa_scale }],
// wpisy co 3 h (czas UTC, bez „Z”): observed = zmierzone, estimated = szacowane, predicted = prognoza na kilka dni.
const KP_URL = "https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json";
const PERIOD_MS = 3 * 60 * 60 * 1000;
const HORIZON_MS = 24 * 60 * 60 * 1000;

const kpSchema = z
  .array(
    z.object({
      time_tag: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/),
      kp: z.number(),
      observed: z.string(),
      noaa_scale: z.string().nullable(),
    }),
  )
  .min(1);
type KpEntry = z.infer<typeof kpSchema>[number];

const startOf = (entry: KpEntry) => Date.parse(`${entry.time_tag}Z`);

const warsaw = (ms: number) =>
  new Intl.DateTimeFormat("pl-PL", {
    timeZone: "Europe/Warsaw",
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(ms);

// Skala Kp 0–9 w tercjach: 4.67 to „5−”, a NOAA liczy je już jako burzę G1 — dlatego zaokrąglamy przed progami.
// Progi zorzy dla Polski są orientacyjne (szerokość geomagnetyczna ~50°).
export function describeKp(value: number) {
  const kp = Math.round(value);
  const poziom =
    kp >= 7 ? "silna burza magnetyczna" : kp >= 5 ? "burza magnetyczna" : kp >= 4 ? "pole niespokojne" : "spokojnie";
  const zorzaWPolsce =
    kp >= 7
      ? "możliwa w całej Polsce przy czystym niebie"
      : kp >= 6
        ? "możliwa na północy Polski, nisko nad horyzontem"
        : kp >= 5
          ? "tylko nad samym Bałtykiem, słabo i nisko — raczej dla aparatu niż dla oka"
          : "raczej nie — za słaba aktywność";
  return { poziom, zorzaWPolsce };
}

export async function getSpaceWeather(fetchFn: typeof fetch = fetch, now: Date = new Date()) {
  const result = await fetchJson(KP_URL, fetchFn);
  if (!result.ok) {
    const blad =
      result.status === null
        ? "Serwis pogody kosmicznej NOAA nie odpowiada — kosmos chwilowo bez zasięgu. Spróbuj za chwilę."
        : `Serwis NOAA zwrócił błąd (${result.status}).`;
    return { blad, pobrano: fetchedAt() };
  }
  const parsed = kpSchema.safeParse(result.data);
  if (!parsed.success) return { blad: "Serwis NOAA zwrócił dane w nieoczekiwanym formacie.", pobrano: fetchedAt() };

  const t = now.getTime();
  const entries = parsed.data;
  const current = entries.find((e) => startOf(e) <= t && t < startOf(e) + PERIOD_MS);
  const next24h = entries.filter((e) => startOf(e) + PERIOD_MS > t && startOf(e) < t + HORIZON_MS);
  if (!current || next24h.length === 0) {
    return { blad: "Dane NOAA nie obejmują bieżącej godziny — spróbuj później.", pobrano: fetchedAt() };
  }
  const peak = next24h.reduce((max, e) => (e.kp > max.kp ? e : max));

  return {
    teraz: { kp: current.kp, skalaNoaa: current.noaa_scale, rodzaj: current.observed, ...describeKp(current.kp) },
    maksimumW24h: {
      kp: peak.kp,
      skalaNoaa: peak.noaa_scale,
      od: warsaw(startOf(peak)),
      do: warsaw(startOf(peak) + PERIOD_MS),
      ...describeKp(peak.kp),
    },
    objasnienie: "Kp 0–9: im wyżej, tym silniejsza burza magnetyczna. Skala NOAA G1–G5 = burza (G1 od Kp 5−, czyli 4,67).",
    zrodlo: "NOAA Space Weather Prediction Center (swpc.noaa.gov)",
    pobrano: fetchedAt(),
  };
}

export const pogodaKosmiczna = tool({
  description:
    "Aktualna pogoda kosmiczna z NOAA: indeks burzy magnetycznej Kp teraz i maksimum w najbliższych 24 h, " +
    "z oceną, czy w Polsce może być widać zorzę polarną. " +
    "Użyj, gdy ktoś pyta o zorzę, burzę magnetyczną, burzę słoneczną albo żartem o to, czy „kosmos sprzyja” dziś rozmowom. " +
    "Fakty (Kp, godziny) przepisz z wyniku; żartować możesz tylko z interpretacji. Nie podawaj danych z pamięci.",
  inputSchema: z.object({}),
  execute: async () => getSpaceWeather(),
});
