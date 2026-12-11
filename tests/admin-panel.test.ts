// Panel administratora: dane (7 dni, zera, koszt „brak danych”), blokada kont (zasady i dziennik), dostęp na każdej stronie i w każdej akcji.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { read } from "./helpers.ts";
import { buildDashboard, buildUserRows, dayOf, estimateCost, lastDays, parsePeriod, windowStart } from "../lib/admin-stats.ts";
import { MODEL_PRICES } from "../lib/model-prices.ts";
import { BAN_DURATION, changeBlock } from "../lib/admin-users.ts";
import { ACCOUNT_BLOCKED_MESSAGE, accountBlocked, consumeQuota } from "../lib/rate-limit.ts";
import { BLOCKED_ATTEMPT_KINDS } from "../lib/security-events.ts";

const NOW = Date.parse("2026-12-11T10:00:00Z");
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const ADMIN = "33333333-3333-4333-8333-333333333333";
const PRICES = { "m/x": { inputPerMillion: 1, outputPerMillion: 3 } };

test("dni: siedem, ostatni to dzisiaj w czasie polskim, a granica 7 dni to polska północ pierwszego dnia", () => {
  const days = lastDays(NOW);
  assert.equal(days.length, 7);
  assert.equal(days[6].key, "2026-12-11");
  assert.equal(days[0].key, "2026-12-05");
  assert.equal(windowStart(NOW), new Date(days[0].start).toISOString());
  // Noc z 10 na 11 grudnia o 23:30 UTC to już 11 grudnia w Polsce.
  assert.equal(dayOf("2026-12-10T23:30:00Z"), "2026-12-11");
  // Zmiana czasu nie gubi ani nie dubluje dnia.
  const march = lastDays(Date.parse("2027-03-30T10:00:00Z"));
  assert.equal(new Set(march.map((day) => day.key)).size, 7);
});

test("dashboard: dzień bez danych to zero (a nie przerwa), tokeny i aktywni użytkownicy liczeni po dniach", () => {
  const dash = buildDashboard({
    now: NOW,
    accountDates: ["2026-12-11T08:00:00Z", "2026-11-01T08:00:00Z"],
    usage: [
      { user_id: A, created_at: "2026-12-11T08:00:00Z", model: "m/x", input_tokens: 1000, output_tokens: 500 },
      { user_id: B, created_at: "2026-12-11T09:00:00Z", model: "m/x", input_tokens: 200, output_tokens: 0 },
      { user_id: A, created_at: "2026-12-09T09:00:00Z", model: "m/x", input_tokens: 100, output_tokens: 100 },
      { user_id: A, created_at: "2026-11-01T09:00:00Z", model: "m/x", input_tokens: 999, output_tokens: 999 },
    ],
    conversations: [{ day: "2026-12-11", n: 3 }, { day: "2026-12-01", n: 9 }],
    prices: PRICES,
  });
  assert.deepEqual(dash.series.tokens, [0, 0, 0, 0, 200, 0, 1700]);
  assert.deepEqual(dash.series.activeUsers, [0, 0, 0, 0, 1, 0, 2]);
  assert.deepEqual(dash.series.conversations, [0, 0, 0, 0, 0, 0, 3], "rozmowa sprzed okna nie wpada do wykresu");
  assert.deepEqual(dash.series.newAccounts, [0, 0, 0, 0, 0, 0, 1]);
  assert.equal(dash.tiles.tokens, 1900);
  assert.equal(dash.tiles.activeUsers, 2);
  assert.equal(dash.tiles.conversations, 3);
  assert.equal(dash.tiles.totalAccounts, 2);
  assert.equal(dash.series.costUsd[2], 0, "dzień bez wywołań kosztuje zero");
});

test("koszt: szacunek z tokenów i ceny; model bez ceny to „brak danych” (null), nigdy zero", () => {
  const rows = [{ model: "m/x", input_tokens: 1_000_000, output_tokens: 1_000_000 }];
  assert.equal(estimateCost(rows, PRICES).usd, 4);
  assert.deepEqual(estimateCost([{ model: "nieznany", input_tokens: 10, output_tokens: 5 }], PRICES), { usd: null, missing: ["nieznany"], calls: 1, unknownCalls: 1 });
  assert.equal(estimateCost([{ model: null, input_tokens: 10, output_tokens: 0 }], PRICES).usd, null);
  assert.equal(estimateCost([], PRICES).usd, 0, "bez żadnych wywołań naprawdę nic nie kosztowało");
  assert.equal(estimateCost([{ model: "nieznany", input_tokens: 0, output_tokens: 0 }], PRICES).usd, 0, "wiersz bez tokenów nie wymaga ceny");
  assert.deepEqual(MODEL_PRICES, {}, "ręczne nadpisania są puste: ceny pobiera panel z OpenRouter, kod niczego nie zgaduje");
  const dash = buildDashboard({ now: NOW, accountDates: null, usage: [{ user_id: A, created_at: "2026-12-11T08:00:00Z", model: "z", input_tokens: 5, output_tokens: 5 }], conversations: null, prices: PRICES });
  assert.equal(dash.tiles.costUsd, null);
  assert.deepEqual(dash.tiles.costMissing, ["z"]);
  assert.equal(dash.series.costUsd[6], null);
  assert.equal(dash.tiles.conversations, null, "brak funkcji SQL = „brak danych”, nie zero");
  assert.equal(dash.tiles.totalAccounts, null);
});

test("tabela użytkowników: tokeny 7 dni i dziś, rozmowy, zablokowane próby, stan konta, ochrona administratora", () => {
  const rows = buildUserRows({
    now: NOW,
    accounts: [
      { id: A, email: "a@firma.pl", created_at: "2026-12-01T00:00:00Z", last_sign_in_at: "2026-12-11T07:00:00Z", banned_until: null },
      { id: B, email: "b@firma.pl", created_at: "2026-12-02T00:00:00Z", last_sign_in_at: null, banned_until: "2126-01-01T00:00:00Z" },
      { id: ADMIN, email: "szef@firma.pl", created_at: "2026-11-01T00:00:00Z", last_sign_in_at: null, banned_until: "2020-01-01T00:00:00Z" },
    ],
    usage: [
      { user_id: A, created_at: "2026-12-11T08:00:00Z", input_tokens: 10, output_tokens: 5 },
      { user_id: A, created_at: "2026-12-09T08:00:00Z", input_tokens: 100, output_tokens: 0 },
    ],
    conversationTotals: new Map([[A, 4]]),
    blockedAttempts: new Map([[A, 2]]),
    isProtected: (account) => account.email === "szef@firma.pl",
  });
  const [a, b, admin] = rows;
  assert.deepEqual([a.tokens7, a.tokensToday, a.conversations, a.blockedAttempts, a.blocked], [115, 15, 4, 2, false]);
  assert.deepEqual([b.tokens7, b.conversations, b.blocked], [0, 0, true]);
  assert.equal(admin.blocked, false, "dawna, wygasła blokada nie liczy się");
  assert.deepEqual(rows.map((row) => row.protectedAccount), [false, false, true]);
  const none = buildUserRows({ now: NOW, accounts: [], usage: [], conversationTotals: null, blockedAttempts: new Map(), isProtected: () => false });
  assert.deepEqual(none, []);
  assert.ok(!BLOCKED_ATTEMPT_KINDS.includes("konto zablokowane" as never), "wpisy administratora nie liczą się jako zablokowane próby kont");
});

type Account = { id: string; email: string | null; banned_until?: string };
function fakeAuthDb(accounts: Account[], options: { logError?: boolean } = {}) {
  const calls: { id: string; ban: string }[] = [];
  const events: Record<string, unknown>[] = [];
  const db = {
    auth: {
      admin: {
        getUserById: async (id: string) => {
          const user = accounts.find((account) => account.id === id);
          return user ? { data: { user }, error: null } : { data: { user: null }, error: new Error("brak") };
        },
        updateUserById: async (id: string, attributes: { ban_duration?: string }) => {
          const user = accounts.find((account) => account.id === id)!;
          const ban = attributes.ban_duration ?? "";
          calls.push({ id, ban });
          user.banned_until = ban === "none" ? undefined : "2126-01-01T00:00:00Z";
          return { data: { user }, error: null };
        },
      },
    },
    from: (table: string) => ({
      insert: async (row: Record<string, unknown>) => {
        assert.equal(table, "security_events");
        if (options.logError) return { error: new Error("zapis") };
        events.push(row);
        return { error: null };
      },
    }),
  };
  return { db: db as never, calls, events };
}

test("blokada: blokuje i odblokowuje przez Supabase Auth, zapisuje kto, kogo i kiedy w security_events", async () => {
  const { db, calls, events } = fakeAuthDb([{ id: A, email: "a@firma.pl" }]);
  const admin = { id: ADMIN, email: "szef@firma.pl" };
  const blocked = await changeBlock(db, admin, A, true, NOW, "szef@firma.pl");
  assert.equal(blocked.ok, true);
  assert.deepEqual(calls, [{ id: A, ban: BAN_DURATION }]);
  assert.equal(events.length, 1);
  assert.deepEqual([events[0].user_id, events[0].user_email, events[0].kind], [ADMIN, "szef@firma.pl", "konto zablokowane"]);
  assert.match(String(events[0].reason), /a@firma\.pl.*A|a@firma\.pl \(id 11111111/);
  const again = await changeBlock(db, admin, A, true, NOW, "szef@firma.pl");
  assert.match(again.message, /już zablokowane/);
  assert.equal(events.length, 1, "powtórka nic nie zmienia i nie dopisuje wpisu");
  const lifted = await changeBlock(db, admin, A, false, NOW, "szef@firma.pl");
  assert.equal(lifted.ok, true);
  assert.deepEqual(calls.at(-1), { id: A, ban: "none" });
  assert.equal(events.at(-1)?.kind, "konto odblokowane");
});

test("blokada: nie zablokujesz siebie ani adresu z ADMIN_EMAILS; zły identyfikator z przeglądarki jest odrzucany", async () => {
  const { db, calls, events } = fakeAuthDb([
    { id: ADMIN, email: "szef@firma.pl" },
    { id: B, email: "Druga.Admin@firma.pl" },
    { id: A, email: "a@firma.pl" },
  ]);
  const admin = { id: ADMIN, email: "szef@firma.pl" };
  const list = "szef@firma.pl, druga.admin@firma.pl";
  assert.equal((await changeBlock(db, admin, ADMIN, true, NOW, list)).ok, false, "siebie");
  assert.equal((await changeBlock(db, admin, B, true, NOW, list)).ok, false, "inny administrator (wielkość liter bez znaczenia)");
  // Nawet gdy administrator zmieni adres w bazie, decyduje konto z bazy, a nie to, co przysłała przeglądarka.
  for (const bad of ["", "nie-uuid", "1; drop table", 5, null, undefined, { id: A }]) {
    assert.equal((await changeBlock(db, admin, bad, true, NOW, list)).ok, false, String(bad));
  }
  assert.equal((await changeBlock(db, admin, A, "tak", NOW, list)).ok, false, "block musi być prawdą albo fałszem");
  assert.equal((await changeBlock(db, admin, "44444444-4444-4444-8444-444444444444", true, NOW, list)).ok, false, "nieistniejące konto");
  assert.equal((await changeBlock(null, admin, A, true, NOW, list)).ok, false, "bez bazy");
  assert.deepEqual([calls.length, events.length], [0, 0], "żadna odmowa nie dotknęła Auth ani dziennika");
});

test("blokada bez wpisu w dzienniku się nie utrzymuje: nieudany zapis cofa zmianę", async () => {
  const accounts: Account[] = [{ id: A, email: "a@firma.pl" }];
  const { db, calls } = fakeAuthDb(accounts, { logError: true });
  const result = await changeBlock(db, { id: ADMIN, email: "szef@firma.pl" }, A, true, NOW, "szef@firma.pl");
  assert.equal(result.ok, false);
  assert.deepEqual(calls.map((call) => call.ban), [BAN_DURATION, "none"]);
  assert.equal(accounts[0].banned_until, undefined);
});

test("blokada działa od razu: limit pyta Auth o stan konta przed każdym wywołaniem modelu i odmawia (403)", async () => {
  const { db } = fakeAuthDb([{ id: A, email: "a@firma.pl", banned_until: "2126-01-01T00:00:00Z" }, { id: B, email: "b@firma.pl" }]);
  assert.equal(await accountBlocked(db, A, NOW), true);
  assert.equal(await accountBlocked(db, B, NOW), false);
  const quota = await consumeQuota(db, { id: A, email: "a@firma.pl" }, "/api/agent", "m/x", 50, NOW, 1000);
  assert.deepEqual([quota.ok, quota.ok === false && quota.status, quota.ok === false && quota.message], [false, 403, ACCOUNT_BLOCKED_MESSAGE]);
  assert.equal(quota.ok === false && quota.kind, "zablokowane konto");
  const source = read("lib/rate-limit.ts");
  assert.ok(source.indexOf("accountBlocked(db, caller.id, now)") < source.indexOf("tokensToday(db, caller.id, now)"), "blokada sprawdzana przed limitami i przed zapisem wiersza");
});

test("dostęp: każda strona panelu sprawdza logowanie i administratora na serwerze przed odczytem danych, nikt poza administratorem nic nie czyta", async () => {
  for (const [file, check] of [["app/admin/dashboard/page.tsx", "loadDashboard(db"], ["app/admin/users/page.tsx", "loadUserRows(db"]] as const) {
    const page = read(file);
    const guard = page.indexOf("guardAdminPage(");
    assert.ok(guard > 0 && guard < page.indexOf("getSupabase()") && guard < page.indexOf(check), `${file}: bramka przed bazą`);
    assert.match(page, /if \(gate\.denied\) return gate\.denied;/);
  }
  const shell = read("app/admin/admin-page.tsx");
  assert.match(shell, /if \(!\(await getUser\(\)\)\) redirect\("\/login"\);/);
  assert.match(shell, /getAdminUser\(\)/);
  assert.match(shell, /Brak dostępu\. Tę stronę widzi tylko administrator\./);
  assert.match(read("lib/admin-guard.ts"), /isAdminEmail\(user\.email\)/);
  // Istniejąca strona bezpieczeństwa ma tę samą zasadę i nowe menu.
  const security = read("app/admin/security/page.tsx");
  assert.ok(security.indexOf("!isAdminEmail(user.email)") < security.indexOf("loadSecurityReport(db)"));
  assert.match(security, /<AdminNav current="security" \/>/);
  // Strona zwykłego użytkownika /dashboard zostaje nietknięta (nie importuje niczego z panelu).
  assert.doesNotMatch(read("app/dashboard/page.tsx"), /admin/i);
});

test("akcja blokady: sprawdza administratora od zera, a identyfikator z przeglądarki przechodzi przez changeBlock", () => {
  const actions = read("app/admin/users/actions.ts");
  assert.match(actions, /^"use server";/);
  const fn = actions.slice(actions.indexOf("export async function setBlocked"));
  assert.ok(fn.indexOf("getAdminUser()") < fn.indexOf("getSupabase()"), "administrator przed bazą");
  assert.match(fn, /if \(!admin\) \{[\s\S]*return \{ ok: false, message: "Brak dostępu\." \}/);
  assert.match(fn, /changeBlock\(getSupabase\(\), admin, accountId, block\)/);
  assert.doesNotMatch(actions, /email/i, "decyzji nie podejmuje się na podstawie adresu z przeglądarki");
  const logic = read("lib/admin-users.ts");
  assert.match(logic, /UUID\.test\(userId\)/);
  assert.match(logic, /target\.id === admin\.id \|\| isAdminEmail\(target\.email, adminEmails\)/);
  assert.match(logic, /kind: block \? "konto zablokowane" : "konto odblokowane"/);
  assert.doesNotMatch(logic, /deleteUser|\.delete\(/, "bez usuwania kont");
});

test("przeglądarka nie dotyka bazy: pliki kliencki panelu nie importują klucza secret ani tabel; dane liczy serwer", async () => {
  const files = (await readdir("app/admin", { recursive: true })).filter((name) => /\.tsx?$/.test(name));
  assert.ok(files.length >= 8);
  for (const name of files) {
    const source = await readFile(`app/admin/${name}`, "utf8");
    if (/^["']use client["']/m.test(source)) {
      assert.doesNotMatch(source, /lib\/supabase|admin-data|security-report|security-events|security_events|api_usage\b.*from\(|service_role/, name);
    }
  }
  const dataLayer = read("lib/admin-data.ts");
  assert.doesNotMatch(dataLayer, /from\("(conversations|messages|user_profiles|notes)"\)/, "treści rozmów, wiadomości, profili i notatek nie czytamy kluczem secret");
  assert.match(dataLayer, /rpc\(name, args\)/);
  assert.match(read("baza.sql"), /admin_conversation_days[\s\S]*security definer[\s\S]*grant execute on function public\.admin_conversation_days\(timestamptz\) to service_role/);
  assert.match(read("baza.sql"), /revoke all on function public\.admin_conversation_totals\(\) from public, anon, authenticated;/);
});

test("menu: link „Panel” widzi tylko administrator, trzy zakładki panelu, proxy nie otwiera /admin bez logowania", () => {
  const nav = read("app/site-nav.tsx");
  assert.match(nav, /ADMIN_ONLY: NavPage\[\] = \["upload", "panel"\]/);
  assert.match(nav, /\{ page: "panel", href: "\/admin\/dashboard", label: "Panel"/);
  const tabs = read("app/admin/admin-nav.tsx");
  for (const href of ["/admin/dashboard", "/admin/users", "/admin/security"]) assert.ok(tabs.includes(href), href);
  const proxy = read("lib/auth/proxy.ts");
  assert.doesNotMatch(proxy, /admin/i, "żaden wyjątek od logowania dla /admin");
});

test("dashboard: cztery kafelki z podpisem źródła i okresu, wykresy Recharts w komponencie klienckim, tabela przewijana w poziomie", () => {
  const page = read("app/admin/dashboard/page.tsx");
  for (const source of ["api_usage", "conversations", "auth.users", "OpenRouter"]) assert.ok(page.includes(source), source);
  assert.equal(page.match(/className="panel admin-tile"/g)?.length, 4);
  assert.match(page, /ostatnie \{period\} dni/i);
  assert.match(page, /"brak danych"/);
  assert.match(read("app/admin/dashboard/charts.tsx"), /^"use client";[\s\S]*from "recharts"/);
  assert.match(read("app/admin/admin.css"), /\.admin-table-scroll \{[^}]*overflow-x: auto;/);
  assert.match(read("package.json"), /"recharts": "\^3/);
});

test("ceny z OpenRouter: pobierane same (USD za token → za milion), z pamięcią podręczną, bez danych użytkowników; błąd = „brak danych”", async () => {
  const { loadOpenRouterPrices, parsePrices, priceFor, resetPriceCache } = await import("../lib/openrouter-prices.ts");
  const listing = {
    data: [
      { id: "a/model", pricing: { prompt: "0.0000005", completion: "0.000002" } },
      { id: "b/embedding", pricing: { prompt: "0.00000002" } },
      { id: "c/zepsuty", pricing: { prompt: "abc" } },
      { id: 5, pricing: { prompt: "1" } },
    ],
  };
  const parsed = parsePrices(listing);
  assert.deepEqual(Object.keys(parsed).sort(), ["a/model", "b/embedding"]);
  assert.ok(Math.abs(parsed["a/model"].inputPerMillion - 0.5) < 1e-9 && Math.abs(parsed["a/model"].outputPerMillion - 2) < 1e-9);
  assert.equal(parsed["b/embedding"].outputPerMillion, 0);
  assert.deepEqual(priceFor("a/model:online", parsed), parsed["a/model"], "końcówka :online nie zmienia ceny tokenów");
  assert.equal(priceFor("nieznany", parsed), undefined);

  resetPriceCache();
  const urls: string[] = [];
  const fakeFetch = (async (url: string, init?: RequestInit) => {
    urls.push(url);
    assert.equal(init?.method, undefined, "zwykłe GET");
    assert.ok(!init?.body && !JSON.stringify(init?.headers).match(/authorization|cookie/i), "bez klucza i bez danych użytkownika");
    return Response.json(listing);
  }) as unknown as typeof fetch;
  const first = await loadOpenRouterPrices(1000, fakeFetch);
  assert.ok(first && first["a/model"]);
  assert.equal(urls.length, 2, "lista modeli czatu i lista modeli do embeddingów");
  await loadOpenRouterPrices(1000 + 60_000, fakeFetch);
  assert.equal(urls.length, 2, "w ciągu godziny z pamięci");
  resetPriceCache();
  const failing = (async () => new Response("błąd", { status: 500 })) as unknown as typeof fetch;
  assert.equal(await loadOpenRouterPrices(5000, failing), null, "bez cen: null, a panel pokaże „brak danych”");
  resetPriceCache();
  const dash = buildDashboard({ now: NOW, accountDates: null, usage: [{ user_id: A, created_at: "2026-12-11T08:00:00Z", model: "a/model", input_tokens: 1_000_000, output_tokens: 1_000_000 }], conversations: null, prices: parsed });
  assert.ok(dash.tiles.costUsd !== null && Math.abs(dash.tiles.costUsd - 2.5) < 1e-9);
  assert.match(read("lib/admin-data.ts"), /prices: \{ \.\.\.\(openRouter \?\? \{\}\), \.\.\.MODEL_PRICES \}/, "ręczny wpis wygrywa");
});

test("podpis źródła z internetu nie wywala czatu na niepełnym adresie", async () => {
  const { sourceLabel } = await import("../lib/source-label.ts");
  assert.equal(sourceLabel({ title: "Tytuł", url: "nie-adres" }), "Tytuł");
  assert.equal(sourceLabel({ title: null, url: "https://www.nbp.pl/kursy" }), "www.nbp.pl");
  assert.equal(sourceLabel({ title: undefined, url: "nbp.pl/kursy" }), "nbp.pl/kursy", "bez „https://” zamiast wyjątku Invalid URL");
  for (const file of ["app/chat.tsx", "app/answer-panel.tsx"]) assert.doesNotMatch(read(file), /new URL\(source\.url\)/, file);
});

test("okres 7 / 30 dni: tylko dozwolone wartości z adresu, kafelki i wykresy liczone z tego samego okna", () => {
  assert.equal(parsePeriod("30"), 30);
  assert.equal(parsePeriod("7"), 7);
  for (const bad of [undefined, "", "0", "365", "-1", "7; drop table", "30.5"]) assert.equal(parsePeriod(bad), 7, String(bad));
  assert.equal(parsePeriod(["30"]), 30, "pierwsza wartość, gdy parametr podano kilka razy");
  assert.equal(lastDays(NOW, 30).length, 30);
  assert.equal(windowStart(NOW, 30), new Date(lastDays(NOW, 30)[0].start).toISOString());
  const usage = [
    { user_id: A, created_at: "2026-12-11T08:00:00Z", model: "m/x", input_tokens: 100, output_tokens: 10 },
    { user_id: B, created_at: "2026-11-20T08:00:00Z", model: "m/x", input_tokens: 50, output_tokens: 5 },
    { user_id: B, created_at: "2026-10-01T08:00:00Z", model: "m/x", input_tokens: 999, output_tokens: 999 },
  ];
  const week = buildDashboard({ now: NOW, accountDates: [], usage, conversations: [], prices: PRICES });
  const month = buildDashboard({ now: NOW, accountDates: [], usage, conversations: [], prices: PRICES, period: 30 });
  assert.equal(week.days.length, 7);
  assert.equal(month.days.length, 30);
  assert.equal(week.tiles.tokens, 110, "7 dni: tylko dzisiejsze wywołanie");
  assert.equal(month.tiles.tokens, 165, "30 dni: dwa wywołania, wiersz sprzed okna nie wpada");
  assert.equal(month.tiles.activeUsers, 2);
  assert.equal(month.series.tokens.length, 30);
  assert.equal(month.series.tokens.reduce((a, b) => a + b, 0), month.tiles.tokens, "wykres i kafelek to ta sama suma");
  const page = read("app/admin/dashboard/page.tsx");
  assert.match(page, /parsePeriod\(\(await searchParams\)\.okres\)/);
  assert.match(page, /loadDashboard\(db, Date\.now\(\), period\)/);
  for (const option of ["PERIODS.map"]) assert.ok(page.includes(option));
  assert.ok(page.indexOf("guardAdminPage(") < page.indexOf("searchParams)"), "adres strony czytany dopiero po bramce administratora");
});

test("tokeny wejściowe i wyjściowe osobno: kafelek, wykres i suma się zgadzają", () => {
  const dash = buildDashboard({
    now: NOW,
    accountDates: [],
    usage: [
      { user_id: A, created_at: "2026-12-11T08:00:00Z", model: "m/x", input_tokens: 1000, output_tokens: 300 },
      { user_id: B, created_at: "2026-12-10T08:00:00Z", model: "m/x", input_tokens: 40, output_tokens: 60 },
    ],
    conversations: [],
    prices: PRICES,
  });
  assert.deepEqual([dash.tiles.inputTokens, dash.tiles.outputTokens, dash.tiles.tokens], [1040, 360, 1400]);
  assert.deepEqual(dash.series.inputTokens.slice(-2), [40, 1000]);
  assert.deepEqual(dash.series.outputTokens.slice(-2), [60, 300]);
  const page = read("app/admin/dashboard/page.tsx");
  assert.match(page, /Wejściowe: \{number\(tiles\.inputTokens\)\}, wyjściowe: \{number\(tiles\.outputTokens\)\}/);
  const charts = read("app/admin/dashboard/charts.tsx");
  assert.match(charts, /dataKey="wejscie"[^>]*stackId="tokeny"/);
  assert.match(charts, /dataKey="wyjscie"[^>]*stackId="tokeny"/);
});

test("koszt częściowo nieznany: kwota z tego, co wyceniono, i opis, ilu wywołań to nie dotyczy; wszystko nieznane = „brak danych”", () => {
  const rows = [
    { model: "m/x", input_tokens: 1_000_000, output_tokens: 0 },
    { model: "m/x", input_tokens: 1_000_000, output_tokens: 0 },
    { model: "nieznany", input_tokens: 500, output_tokens: 500 },
    { model: null, input_tokens: 1, output_tokens: 0 },
    { model: "m/x", input_tokens: 0, output_tokens: 0 },
  ];
  const mixed = estimateCost(rows, PRICES);
  assert.equal(mixed.usd, 2, "dwa wyceniane wywołania po 1 USD");
  assert.deepEqual([mixed.calls, mixed.unknownCalls], [4, 2], "wiersz bez tokenów nie jest wywołaniem z kosztem");
  assert.deepEqual(mixed.missing, ["(brak nazwy modelu)", "nieznany"]);
  assert.equal(estimateCost([rows[2], rows[3]], PRICES).usd, null);
  const dash = buildDashboard({ now: NOW, accountDates: [], conversations: [], prices: PRICES, usage: rows.map((row) => ({ ...row, user_id: A, created_at: "2026-12-11T08:00:00Z" })) });
  assert.deepEqual([dash.tiles.costUsd, dash.tiles.costCalls, dash.tiles.costUnknownCalls], [2, 4, 2]);
  const page = read("app/admin/dashboard/page.tsx");
  assert.match(page, /Nie znamy kosztu dla \$\{number\(unknown\)\} z \$\{number\(tiles\.costCalls\)\} wywołań/);
  assert.match(page, /więc kwota ich nie zawiera/);
});

test("dostęp do danych dashboardu: konto spoza ADMIN_EMAILS i osoba niezalogowana nie dostają ani strony, ani żadnego odczytu danych", async () => {
  // Bramka (admin-page.tsx) zwraca stronę odmowy albo przekierowanie PRZED odczytem; strona nie ma innej drogi do danych.
  const shell = read("app/admin/admin-page.tsx");
  assert.ok(shell.indexOf('redirect("/login")') < shell.indexOf("getAdminUser()"), "najpierw logowanie, potem lista administratorów");
  assert.match(shell, /if \(admin\) return \{ admin \};[\s\S]*recordEvent\("brak dostępu"[\s\S]*denied:/);
  for (const file of ["app/admin/dashboard/page.tsx", "app/admin/users/page.tsx"]) {
    const page = read(file);
    const lines = page.split("\n");
    const gate = lines.findIndex((line) => line.includes("guardAdminPage("));
    const returned = lines.findIndex((line, index) => index > gate && line.includes("if (gate.denied) return gate.denied;"));
    assert.ok(gate > 0 && returned === gate + 1, `${file}: odmowa zwracana od razu po bramce`);
    for (const dataCall of ["getSupabase()", "loadDashboard(", "loadUserRows(", "searchParams"]) {
      const at = lines.findIndex((line, index) => index > returned && line.includes(dataCall));
      const before = lines.findIndex((line, index) => index < returned && index > 12 && line.includes(dataCall));
      assert.equal(before, -1, `${file}: ${dataCall} nie występuje przed bramką`);
      assert.ok(at === -1 || at > returned);
    }
  }
  // Jedyne miejsca, które czytają dane panelu: te dwie strony i akcja blokady (każda za bramką). Żaden endpoint API ani plik kliencki.
  const readers: string[] = [];
  for (const dir of ["app", "lib"]) {
    for (const name of await readdir(dir, { recursive: true })) {
      if (!/\.tsx?$/.test(name)) continue;
      const source = await readFile(`${dir}/${name}`, "utf8");
      if (/loadDashboard\(|loadUserRows\(|loadAccounts\(|from "\.\.\/(\.\.\/)*lib\/admin-data"/.test(source) && !name.endsWith("admin-data.ts")) readers.push(`${dir}/${name}`);
    }
  }
  assert.deepEqual(readers.sort(), ["app/admin/dashboard/page.tsx", "app/admin/users/page.tsx"]);
  assert.ok(!(await readdir("app/api", { recursive: true })).some((name) => /admin/i.test(name)), "brak endpointu API z danymi panelu");
  // Przekierowanie niezalogowanych robi proxy dla każdego adresu /admin/... (także z parametrem ?okres=).
  assert.doesNotMatch(read("lib/auth/proxy.ts"), /admin/i);
});
