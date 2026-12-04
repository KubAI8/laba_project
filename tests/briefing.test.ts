import assert from "node:assert/strict";
import test from "node:test";
import { MockLanguageModelV4 } from "ai/test";
import { requireBearerSecret } from "../lib/auth/automation.ts";
import { createBriefing } from "../lib/briefing.ts";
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

function fakeDb(error: unknown = null) {
  const rows: Record<string, unknown>[] = [];
  const db = {
    from: (table: string) => ({
      insert: (row: Record<string, unknown>) => {
        rows.push({ table, ...row });
        return { select: () => ({ single: async () => ({ data: error ? null : { id: 1, created_at: "x" }, error }) }) };
      },
    }),
  };
  return { db: db as never, rows };
}

const run = (m: MockLanguageModelV4, db: never, fetchFn = onlyNews) =>
  createBriefing({ model: m, db, trigger: "cron", describeError: () => "Model nie odpowiada.", fetchFn, now: NOW });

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

test("briefing: mówi, czego brakuje, linki dopisuje kod, zapis ze statusem ok i źródłami", async () => {
  const mock = model("Podsumowanie.");
  const { db, rows } = fakeDb();
  const result = await run(mock, db);
  assert.equal(result.ok, true);
  const content = (result as { briefing: { content: string } }).briefing.content;
  assert.match(content, /^Brakuje:\n• pogody: .*\n• kursu EUR: .*\n• kursu USD: /);
  assert.match(content, /Podsumowanie\.\n\nWiadomości:\n1\. [\s\S]*https:\/\/n\.pl\/1\?a=1&b=2/);
  assert.doesNotMatch(JSON.stringify(mock.doGenerateCalls[0].prompt), /https:\/\/n\.pl/, "model nie dostaje linków");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].table, "briefings");
  assert.equal(rows[0].status, "ok");
  assert.equal(rows[0].trigger_type, "cron");
  assert.ok(rows[0].sources);
});

test("briefing: brak wszystkich danych, pusta odpowiedź modelu i błąd zapisu dają czytelny błąd", async () => {
  const silent = model("x");
  const none = fakeDb();
  assert.equal((await run(silent, none.db, offline)).ok, false);
  assert.equal(silent.doGenerateCalls.length, 0, "bez danych nie ma wywołania modelu");
  assert.equal(none.rows.length, 0);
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
