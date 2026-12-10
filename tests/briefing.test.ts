import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { MockLanguageModelV4 } from "ai/test";
import { requireBearerSecret } from "../lib/auth/automation.ts";
import { createBriefing, cronTrigger, polishTime, runReport } from "../lib/briefing.ts";
import { clearHolidayCache, getDaysOff } from "../lib/holidays.ts";
import { getBriefingModelId } from "../lib/model.ts";
import { getNews, newsFeedUrl, parseNews } from "../lib/news.ts";

const NOW = new Date("2026-12-04T08:00:00Z");
const item = (title: string, date: string, link: string) =>
  `<item><title>${title} - Serwis</title><link>${link}</link><pubDate>${date}</pubDate><source url="https://s.pl">Serwis</source></item>`;
const FEED = `<rss><channel>
${item("Stara", "Mon, 23 Nov 2026 10:00:00 GMT", "https://n.pl/stara")}
${item("Druga", "Wed, 02 Dec 2026 10:00:00 GMT", "https://n.pl/2")}
${item("Najnowsza &amp; &quot;ważna&quot;", "Thu, 03 Dec 2026 10:00:00 GMT", "https://n.pl/1?a=1&amp;b=2")}
${item("Czwarta", "Mon, 30 Nov 2026 10:00:00 GMT", "https://n.pl/4")}
${item("Trzecia", "Tue, 01 Dec 2026 10:00:00 GMT", "https://n.pl/3")}
${item("Zły link", "Thu, 03 Dec 2026 11:00:00 GMT", "javascript:alert(1)")}
</channel></rss>`;

// Pogoda i NBP nie odpowiadają, działa tylko kanał RSS.
const onlyNews = (async (url: string) => {
  if (url.startsWith("https://news.google.com/")) return new Response(FEED);
  throw new Error("offline");
}) as typeof fetch;
const holiday = (date: string, localName: string) => ({ date, localName, name: localName, global: true, counties: null, types: ["Public"] });
const HOLIDAYS: Record<string, unknown[]> = {
  "2026": [holiday("2026-12-24", "Wigilia"), holiday("2026-12-25", "Boże Narodzenie")],
  "2027": [holiday("2027-01-01", "Nowy Rok")],
};

// Wszystkie źródła odpowiadają; kurs NBP z daty podanej w `nbpDate`.
const allSources = (nbpDate: string) =>
  (async (url: string) => {
    if (url.startsWith("https://news.google.com/")) return new Response(FEED);
    if (url.startsWith("https://date.nager.at/")) return Response.json(HOLIDAYS[url.match(/\/(\d{4})\/PL$/)![1]]);
    if (url.startsWith("https://geocoding-api.open-meteo.com/")) {
      return Response.json({ results: [{ name: "Warszawa", country: "Polska", latitude: 52.2, longitude: 21 }] });
    }
    if (url.startsWith("https://api.open-meteo.com/")) {
      const one = (v: number) => [v];
      return Response.json({
        daily: {
          time: ["2026-12-04"],
          weather_code: one(3),
          temperature_2m_max: one(4.5),
          temperature_2m_min: one(-1.2),
          precipitation_sum: one(0),
          precipitation_probability_max: one(10),
          wind_speed_10m_max: one(18),
        },
      });
    }
    if (url.startsWith("https://api.nbp.pl/")) {
      const code = url.includes("/eur/") ? "EUR" : "USD";
      return Response.json({ code, currency: code, rates: [{ effectiveDate: nbpDate, mid: code === "EUR" ? 4.2345 : 3.9876 }] });
    }
    throw new Error("offline");
  }) as typeof fetch;

const offline = (async () => {
  throw new Error("offline");
}) as typeof fetch;

const model = (text: string) =>
  new MockLanguageModelV4({
    doGenerate: async () =>
      ({
        content: [{ type: "text", text }],
        finishReason: { unified: "stop", raw: "stop" },
        usage: { inputTokens: { total: 1 }, outputTokens: { total: 1 } },
        warnings: [],
      }) as never,
  });

// `existing` to wiersze, które „już są w bazie” dla zapytania o dzisiejszy briefing z harmonogramu.
function fakeDb(error: unknown = null, existing: unknown[] = []) {
  const rows: Record<string, unknown>[] = [];
  const filters: unknown[][] = [];
  const query = {
    eq: (...args: unknown[]) => (filters.push(["eq", ...args]), query),
    neq: (...args: unknown[]) => (filters.push(["neq", ...args]), query),
    limit: async () => ({ data: existing, error: null }),
  };
  const db = {
    from: (table: string) => ({
      select: () => query,
      insert: (row: Record<string, unknown>) => {
        rows.push({ table, ...row });
        return { select: () => ({ single: async () => ({ data: error ? null : { id: 1, created_at: row.created_at }, error }) }) };
      },
    }),
  };
  return { db: db as never, rows, filters };
}

const run = (m: MockLanguageModelV4, db: never, fetchFn = onlyNews) => {
  // Święta są w pamięci podręcznej na cały proces — bez czyszczenia test „offline” dostałby dane z poprzedniego.
  clearHolidayCache();
  return createBriefing({ model: m, db, trigger: "cron", describeError: () => "Model nie odpowiada.", fetchFn, now: NOW });
};

test("prasówka: trzy najnowsze z 7 dni, bez nazwy serwisu w tytule, link dokładnie z kanału", () => {
  const news = parseNews(FEED, NOW);
  assert.deepEqual(news.map((n) => n.tytul), ['Najnowsza & "ważna"', "Druga", "Trzecia"]);
  assert.deepEqual(news[0], { tytul: 'Najnowsza & "ważna"', serwis: "Serwis", data: "2026-12-03", link: "https://n.pl/1?a=1&b=2" });
  assert.match(newsFeedUrl("a b&c"), /rss\/search\?q=a\+b%26c\+when%3A7d&hl=pl/);
});

test("prasówka: brak sieci i pusty kanał to pole blad, nie wyjątek", async () => {
  assert.match(((await getNews(offline, NOW)) as { blad: string }).blad, /nie odpowiada/);
  const empty = (async () => new Response("<rss></rss>")) as typeof fetch;
  assert.match(((await getNews(empty, NOW)) as { blad: string }).blad, /Brak wiadomości/);
});

test("briefing: braki to status częściowy, linki dopisuje kod, dane źródłowe osobno od podsumowania", async () => {
  const mock = model("Podsumowanie.");
  const { db, rows } = fakeDb();
  const result = await run(mock, db);
  assert.equal(result.ok, true);
  const briefing = (result as { briefing: { content: string; status: string } }).briefing;
  assert.equal(briefing.status, "częściowy");
  assert.match(briefing.content, /^Poranna odprawa zespołu, 2026-12-04 09:00 \(Europe\/Warsaw, UTC\+1\)\n\nBrakuje:\n• dni wolnych: .*\n• pogody: .*\n• kursu EUR: .*\n• kursu USD: /);
  assert.match(briefing.content, /Podsumowanie:\nPodsumowanie\.\n\nDane źródłowe:\nWiadomości \(Google News \(RSS\), pobrano [\s\S]*1\. [\s\S]*https:\/\/n\.pl\/1\?a=1&b=2/);
  assert.doesNotMatch(JSON.stringify(mock.doGenerateCalls[0].prompt), /https:\/\/n\.pl/, "model nie dostaje linków");
  assert.equal(mock.doGenerateCalls[0].temperature, 0);
  const sent = JSON.stringify(mock.doGenerateCalls[0].prompt);
  assert.match(sent, /Nie pisz nic o dniu tygodnia, dniach roboczych/, "bez danych o świętach model ma o nich milczeć");
  assert.doesNotMatch(sent, /czy dziś jest dzień roboczy/);
  assert.match(sent, /Data: 2026-12-04 \(piątek\)/);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].table, "briefings");
  assert.equal(rows[0].status, "częściowy");
  assert.equal(rows[0].trigger_type, "cron");
  const sources = rows[0].sources as Record<string, any>;
  assert.equal(sources.pogoda.zrodlo, "Open-Meteo (open-meteo.com)");
  assert.ok(sources.pogoda.blad && sources.pogoda.pobrano);
  assert.equal(sources.kursy[0].waluta, "EUR");
  assert.equal(sources.prasowka.zrodlo, "Google News (RSS)");
  assert.doesNotMatch(JSON.stringify(sources), /Podsumowanie\./, "w źródłach nie ma tekstu modelu");
});

test("briefing: komplet danych to status ok; kurs z poprzedniego dnia roboczego ma swoją datę", async () => {
  const same = fakeDb();
  const today = (await run(model("Gotowe."), same.db, allSources("2026-12-04"))) as { briefing: { status: string; content: string } };
  assert.equal(today.briefing.status, "ok");
  assert.doesNotMatch(today.briefing.content, /Brakuje/);
  assert.doesNotMatch(today.briefing.content, /poprzedniego dnia roboczego/);
  assert.equal((same.rows[0].sources as any).kursy[0].zDzisiaj, true);

  const mock = model("Gotowe.");
  const older = fakeDb();
  const result = (await run(mock, older.db, allSources("2026-12-03"))) as { briefing: { status: string; content: string } };
  assert.equal(result.briefing.status, "ok");
  assert.match(result.briefing.content, /Kurs EUR: 4\.2345 PLN, tabela NBP z 2026-12-03 — z poprzedniego dnia roboczego \(NBP, tabela A \(api\.nbp\.pl\), pobrano /);
  assert.match(result.briefing.content, /Pogoda, Warszawa, 2026-12-04: .*-1\.2–4\.5 °C/);
  assert.match(
    result.briefing.content,
    /Dni wolne:\nDziś \(piątek, 2026-12-04\) jest dzień roboczy\.\nNajbliższe święto: Wigilia, czwartek, 2026-12-24 \(za 20 dni\)\.\n\(Nager\.Date/,
  );
  assert.match(JSON.stringify(mock.doGenerateCalls[0].prompt), /Najbliższe święto: Wigilia/);
  assert.match(JSON.stringify(mock.doGenerateCalls[0].prompt), /w tej kolejności: czy dziś jest dzień roboczy/);
  const sources = older.rows[0].sources as Record<string, any>;
  assert.equal(sources.dniWolne.zrodlo, "Nager.Date (date.nager.at)");
  assert.equal(sources.dniWolne.najblizszeSwieto.data, "2026-12-24");
  assert.equal(sources.kursy[0].dataDanych, "2026-12-03");
  assert.equal(sources.kursy[0].zDzisiaj, false);
  assert.equal(sources.kursy[0].kursSredniPLN, 4.2345);
  assert.equal(sources.pogoda.dataDanych, "2026-12-04");
  assert.match(JSON.stringify(mock.doGenerateCalls[0].prompt), /tabela z 2026-12-03/);
});

test("dni wolne: weekend podaje najbliższy dzień roboczy, po ostatnim święcie liczy się przyszły rok", async () => {
  clearHolidayCache();
  const saturday = (await getDaysOff("PL", "2026-12-05", allSources("x"))) as any;
  assert.equal(saturday.dzienRoboczy, false);
  assert.equal(saturday.najblizszyDzienRoboczy.data, "2026-12-07");
  const late = (await getDaysOff("PL", "2026-12-28", allSources("x"))) as any;
  assert.deepEqual([late.najblizszeSwieto.data, late.najblizszeSwieto.zaDni], ["2027-01-01", 4]);
  clearHolidayCache();
});

test("briefing: brak wszystkich danych, pusta odpowiedź modelu i błąd zapisu dają czytelny błąd", async () => {
  const silent = model("x");
  const none = fakeDb();
  const down = (await run(silent, none.db, offline)) as { ok: boolean; message: string };
  assert.equal(down.ok, false);
  assert.match(down.message, /żadne źródło danych nie odpowiedziało[\s\S]*Brakuje:/);
  assert.equal(silent.doGenerateCalls.length, 0, "bez danych nie ma wywołania modelu");
  assert.equal(none.rows.length, 1, "wiersz ze statusem błąd zostaje w bazie");
  assert.equal(none.rows[0].status, "błąd");
  assert.equal(none.rows[0].trigger_type, "cron");
  assert.match(none.rows[0].content as string, /nie odpowiedziało/);
  assert.ok((none.rows[0].sources as any).pogoda.blad);
  const blank = fakeDb();
  assert.equal((await run(model("  "), blank.db)).ok, false);
  assert.equal(blank.rows.length, 0, "nieudany briefing nie jest zapisywany");
  assert.match(((await run(model("ok"), fakeDb({ message: "x" }).db)) as { message: string }).message, /zapisać/);
});

test("sekret crona: 401 bez zmiennej, bez nagłówka i ze złym nagłówkiem; model briefingu ma zapas", () => {
  const saved = { ...process.env };
  const req = (authorization?: string) => new Request("http://x", { headers: authorization ? { authorization } : {} });
  try {
    delete process.env.CRON_SECRET;
    assert.equal(requireBearerSecret(req("Bearer undefined"), "CRON_SECRET")?.status, 401);
    process.env.CRON_SECRET = "test-secret";
    for (const header of [undefined, "test-secret", "Bearer zle-secret!", "Bearer test-secret2"]) {
      assert.equal(requireBearerSecret(req(header), "CRON_SECRET")?.status, 401);
    }
    assert.equal(requireBearerSecret(req("Bearer test-secret"), "CRON_SECRET"), null);
    process.env.OPENROUTER_MODEL = "czat";
    delete process.env.OPENROUTER_BRIEFING_MODEL;
    assert.equal(getBriefingModelId(), "czat");
    process.env.OPENROUTER_BRIEFING_MODEL = "poranny";
    assert.equal(getBriefingModelId(), "poranny");
  } finally {
    process.env = saved;
  }
});

test("harmonogram: vercel.json wskazuje istniejący endpoint; nagłówek crona decyduje o wyzwalaczu", () => {
  const { crons } = JSON.parse(readFileSync("vercel.json", "utf8"));
  assert.deepEqual(crons, [{ path: "/api/cron/morning", schedule: "0 8 * * 1-5" }]);
  assert.ok(existsSync(`app${crons[0].path}/route.ts`));
  assert.equal(cronTrigger(new Headers({ "x-vercel-cron-schedule": "0 8 * * 1-5" })), "cron");
  assert.equal(cronTrigger(new Headers()), "ręcznie");
});

test("czas: w bazie UTC, w treści czas polski ze strefą (zimą UTC+1, latem UTC+2)", async () => {
  assert.equal(polishTime(NOW), "2026-12-04 09:00 (Europe/Warsaw, UTC+1)");
  assert.equal(polishTime(new Date("2026-07-01T05:00:00Z")), "2026-07-01 07:00 (Europe/Warsaw, UTC+2)");
  const { db, rows } = fakeDb();
  const result = (await run(model("ok"), db)) as { briefing: { content: string } };
  assert.equal(rows[0].created_at, "2026-12-04T08:00:00.000Z");
  assert.equal((rows[0].sources as any).prasowka.pobrano, "2026-12-04T08:00:00.000Z");
  assert.match(result.briefing.content, /pobrano 09:00 \(Europe\/Warsaw, UTC\+1\)/);
});

test("harmonogram: drugie wywołanie tego samego dnia nie tworzy briefingu, ręczne zawsze tworzy", async () => {
  const existing = [{ id: 7, created_at: "2026-12-04T05:00:00+00:00", status: "ok" }];
  const silent = model("x");
  const twice = fakeDb(null, existing);
  const noFetch = (async () => assert.fail("duplikat nie pobiera danych")) as typeof fetch;
  const result = await run(silent, twice.db, noFetch);
  assert.deepEqual(result, { ok: true, duplicate: true, briefing: existing[0] });
  assert.equal(silent.doGenerateCalls.length, 0);
  assert.equal(twice.rows.length, 0);
  assert.deepEqual(twice.filters, [["eq", "trigger_type", "cron"], ["eq", "sources->>dzien", "2026-12-04"], ["neq", "status", "błąd"]]);
  assert.deepEqual(runReport("cron", result, NOW), { wyzwalacz: "cron", status: "już jest (ok)", godzina: "2026-12-04 06:00 (Europe/Warsaw, UTC+1)" });

  const manual = fakeDb(null, existing);
  clearHolidayCache();
  const created = await createBriefing({ model: model("ok"), db: manual.db, trigger: "ręcznie", describeError: String, fetchFn: onlyNews, now: NOW });
  assert.equal(manual.rows.length, 1);
  assert.deepEqual(runReport("ręcznie", created, NOW), { wyzwalacz: "ręcznie", status: "częściowy", godzina: "2026-12-04 09:00 (Europe/Warsaw, UTC+1)" });
});
