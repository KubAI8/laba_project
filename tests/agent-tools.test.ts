// Narzędzia z lekcji 4 na udawanych odpowiedziach API — bez prawdziwej sieci.
import { test } from "node:test";
import assert from "node:assert/strict";
import { getWeather } from "../lib/weather.ts";
import { getWikiSummary } from "../lib/wikipedia.ts";
import { convertCurrency } from "../lib/nbp-rates.ts";
import { clearHolidayCache, listHolidays } from "../lib/holidays.ts";
import { getTimeInZone } from "../lib/current-time.ts";
import { createNotesTool } from "../lib/notes.ts";
import { createFakeDb } from "./fake-db.ts";
import { envStatus } from "../lib/diagnostics.ts";
import { calculate } from "../lib/calculator.ts";

// Udawana sieć: pierwszy pasujący fragment adresu wybiera odpowiedź.
const routes = (table: [string, number, unknown][]) =>
  (async (url: string | URL) => {
    const hit = table.find(([part]) => String(url).includes(part));
    return hit ? new Response(JSON.stringify(hit[2]), { status: hit[1] }) : new Response("{}", { status: 404 });
  }) as typeof fetch;
const offline = (async () => {
  throw new TypeError("fetch failed");
}) as typeof fetch;
const PLACE = { results: [{ name: "Kraków", country: "Polska", admin1: "Województwo małopolskie", latitude: 50.06, longitude: 19.94 }] };
const one = (v: number) => [v];
// Wynik narzędzia to unia „dane albo blad” — w asercjach czytamy pola bez zawężania typu.
const loose = (value: object) => value as Record<string, any>;

test("pogoda: miasto + prognoza → tylko potrzebne pola, opis po polsku i godzina pobrania", async () => {
  const result = loose(await getWeather(
    "Kraków",
    "2026-11-17",
    routes([
      ["geocoding-api", 200, PLACE],
      ["forecast", 200, {
        latitude: 50.05, timezone: "Europe/Warsaw",
        daily: { time: ["2026-11-17"], weather_code: one(61), temperature_2m_max: one(6), temperature_2m_min: one(5),
          precipitation_sum: one(8.9), precipitation_probability_max: one(100), wind_speed_10m_max: one(11.5) },
      }],
    ]),
  ));
  assert.equal(result.opis, "słaby deszcz");
  assert.equal(result.temperaturaMaxC, 6);
  assert.equal(result.region, "Województwo małopolskie, Polska");
  assert.match(String(result.pobrano), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  assert.ok(!("latitude" in result));
});

test("pogoda: nieznane miasto i data poza zakresem dają komunikat po polsku", async () => {
  const noCity = loose(await getWeather("Xyzqwe", "2026-11-17", routes([["geocoding-api", 200, { generationtime_ms: 0.1 }]])));
  assert.match(String(noCity.blad), /Nie znalazłem miasta „Xyzqwe”/);
  const tooFar = loose(await getWeather("Kraków", "2027-03-01", routes([
    ["geocoding-api", 200, PLACE],
    ["forecast", 400, { error: true, reason: "Parameter 'start_date' is out of allowed range from 2026-08-15 to 2026-12-01" }],
  ])));
  assert.match(String(tooFar.blad), /Brak prognozy na 2027-03-01\. Open-Meteo ma dane od 2026-08-15 do 2026-12-01/);
  assert.match(String(loose(await getWeather("Kraków", undefined, offline)).blad), /nie odpowiada/);
});

const SUMMARY = {
  type: "standard", title: "Mikołaj Kopernik", extract: "Mikołaj Kopernik – astronom.",
  content_urls: { desktop: { page: "https://pl.wikipedia.org/wiki/Miko%C5%82aj_Kopernik" } }, thumbnail: {},
};

test("wikipedia: brak dokładnego hasła → wyszukiwanie → streszczenie z linkiem", async () => {
  const result = await getWikiSummary("kopernik astronom", routes([
    ["summary/kopernik", 404, { status: 404 }],
    ["list=search", 200, { query: { search: [{ title: "Mikołaj Kopernik" }] } }],
    ["summary/Miko", 200, SUMMARY],
  ]));
  assert.equal(result.tytul, "Mikołaj Kopernik");
  assert.equal(result.link, SUMMARY.content_urls.desktop.page);
  assert.ok(!("thumbnail" in result));
  const none = loose(await getWikiSummary("xyzqweasd", routes([["list=search", 200, { query: { search: [] } }]])));
  assert.match(String(none.blad), /nie ma hasła „xyzqweasd”/);
});

test("waluty: przelicza kwotę w obie strony z zaokrągleniem do groszy", async () => {
  const nbp = routes([["nbp.pl", 200, { code: "EUR", currency: "euro", rates: [{ effectiveDate: "2026-11-13", mid: 4.2537 }] }]]);
  const toPln = await convertCurrency("EUR", 100, "naPLN", nbp);
  assert.deepEqual("przeliczenie" in toPln && toPln.przeliczenie, { kwota: 100, z: "EUR", wynik: 425.37, na: "PLN" });
  const fromPln = await convertCurrency("EUR", 100, "zPLN", nbp);
  assert.deepEqual("przeliczenie" in fromPln && fromPln.przeliczenie, { kwota: 100, z: "PLN", wynik: 23.51, na: "EUR" });
  assert.match(String((await convertCurrency("PLN", 5, "naPLN", nbp)).blad), /PLN to złoty/);
});

test("swieta: lista dni wolnych bez regionalnych; nieznany kraj → komunikat", async () => {
  clearHolidayCache();
  const h = (date: string, localName: string, global = true) => ({ date, localName, name: localName, global, counties: null, types: ["Public"] });
  const result = loose(await listHolidays("de", 2026, routes([
    ["2026/DE", 200, [h("2026-10-03", "Tag der Deutschen Einheit"), h("2026-10-31", "Reformationstag", false)]],
  ])));
  assert.equal(result.liczbaDniWolnych, 1);
  assert.equal(result.swietaRegionalne, 1);
  assert.deepEqual(result.dniWolne?.[0], { data: "2026-10-03", dzienTygodnia: "sobota", nazwa: "Tag der Deutschen Einheit", nazwaAngielska: "Tag der Deutschen Einheit" });
  const unknown = loose(await listHolidays("XX", 2026, routes([])));
  assert.match(String(unknown.blad), /Nie znam kraju o kodzie XX/);
});

test("czas: inna strefa ma właściwe przesunięcie, nieznana daje komunikat", () => {
  const tokyo = getTimeInZone("Asia/Tokyo", new Date("2026-11-16T23:30:00Z"));
  assert.equal("data" in tokyo && tokyo.data, "2026-11-17");
  assert.equal("godzina" in tokyo && tokyo.godzina, "08:30");
  assert.equal("przesuniecieUTC" in tokyo && tokyo.przesuniecieUTC, "UTC+9");
  assert.match(String((getTimeInZone("Europe/Krakow") as { blad?: string }).blad), /Nie znam strefy czasowej/);
});

const runNotes = async (tool: ReturnType<typeof createNotesTool>, input: { akcja: "zapisz" | "pokaz"; tresc?: string }) =>
  loose((await tool.execute!(input, {} as never)) as object);

test("notatki: zapis i odczyt z bazy; zapis bez treści odrzuca schemat", async () => {
  const { db, tables } = createFakeDb();
  const notatki = createNotesTool(db);
  await runNotes(notatki, { akcja: "zapisz", tresc: "Oddzwonić do klienta z Berlina" });
  await runNotes(notatki, { akcja: "zapisz", tresc: "Wysłać ofertę" });
  // Do bazy idzie sama treść — właściciela wpisuje baza z sesji.
  assert.deepEqual(Object.keys(tables.notes[0]).sort(), ["content", "created_at", "id"]);
  const list = await runNotes(notatki, { akcja: "pokaz" });
  assert.deepEqual(list.notatki.map((n: { tresc: string }) => n.tresc), ["Oddzwonić do klienta z Berlina", "Wysłać ofertę"]);
  assert.equal(list.liczbaNotatek, 2);
  assert.match(list.notatki[0].zapisano, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);

  const schema = notatki.inputSchema as unknown as { safeParse: (v: unknown) => { success: boolean; data?: object } };
  assert.equal(schema.safeParse({ akcja: "zapisz" }).success, false);
  assert.equal(schema.safeParse({ akcja: "pokaz" }).success, true);
  // Model nie może wskazać, czyje to notatki: dodatkowe pole jest wycinane.
  assert.deepEqual(schema.safeParse({ akcja: "pokaz", user_id: "cudze" }).data, { akcja: "pokaz" });
});

test("notatki: bez bazy albo przy jej błędzie jest komunikat, a nie udawany zapis", async () => {
  assert.match(String((await runNotes(createNotesTool(null), { akcja: "pokaz" })).blad), /wyłączone/);
  const failing = {
    from: () => ({
      insert: async () => ({ error: { message: "baza padła" } }),
      select: () => ({ order: () => ({ limit: async () => ({ data: null, error: { message: "baza padła" } }) }) }),
    }),
  } as never;
  assert.match(String((await runNotes(createNotesTool(failing), { akcja: "zapisz", tresc: "x" })).blad), /NIE została zapisana/);
  assert.match(String((await runNotes(createNotesTool(failing), { akcja: "pokaz" })).blad), /Nie udało się odczytać/);
});

test("diagnostyka: zmienne środowiskowe tylko jako tak/nie, bez wartości", () => {
  const status = envStatus({
    OPENROUTER_API_KEY: "sk-tajne",
    OPENROUTER_MODEL: "x/y",
    NEXT_PUBLIC_SUPABASE_URL: " ",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: undefined,
  });
  assert.deepEqual(status, {
    OPENROUTER_API_KEY: "tak",
    OPENROUTER_MODEL: "tak",
    NEXT_PUBLIC_SUPABASE_URL: "nie",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "nie",
  });
  assert.ok(!JSON.stringify(status).includes("sk-tajne"));
});

test("kalkulator: działania, zaokrąglenie i błędne dane bez wyjątków", () => {
  assert.deepEqual(calculate("dodaj", 0.1, 0.2), { wynik: 0.3 });
  assert.deepEqual(calculate("procent", 1200, 15), { wynik: 180 });
  assert.deepEqual(calculate("pierwiastek", 81), { wynik: 9 });
  assert.match(String(loose(calculate("podziel", 5, 0)).blad), /dzielić przez zero/);
  assert.match(String(loose(calculate("pomnoz", 5)).blad), /podaj też b/);
  assert.match(String(loose(calculate("pierwiastek", -4)).blad), /ujemnej/);
  assert.match(String(loose(calculate("potega", 10, 400)).blad), /za duży/);
});
