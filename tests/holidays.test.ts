// Narzędzie swietaWKraju na udawanym API Nager.Date — bez sieci.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { generateText, isStepCount } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { checkDay, clearHolidayCache, getHolidays, nextWorkingDay, swietaWKraju } from "../lib/holidays.ts";
import { addDaysWarsaw, dataZaDni } from "../lib/current-time.ts";
import { STUDIO_NOVA_INSTRUCTIONS } from "../lib/chat-instructions.ts";

const h = (date: string, localName: string, global = true, counties: string[] | null = null) => ({
  date, localName, name: localName, countryCode: "XX", fixed: false, global, counties, launchYear: null, types: ["Public"],
});
const DATA: Record<string, unknown[]> = {
  "2026/PL": [h("2026-11-11", "Narodowe Święto Niepodległości"), h("2026-12-24", "Wigilia Bożego Narodzenia"),
    h("2026-12-25", "Boże Narodzenie"), h("2026-12-26", "Drugi Dzień Bożego Narodzenia")],
  "2027/PL": [h("2027-01-01", "Nowy Rok"), h("2027-01-06", "Święto Trzech Króli")],
  "2026/DE": [h("2026-10-03", "Tag der Deutschen Einheit"), h("2026-10-31", "Reformationstag", false, ["DE-BB", "DE-SN"])],
};

// Udany wynik (bez pola „blad”) — w tych testach API zawsze odpowiada.
type DayOk = Extract<Awaited<ReturnType<typeof checkDay>>, { dzienRoboczy: boolean }>;
const day = async (country: "PL" | "DE", iso: string, fetchFn: typeof fetch = fakeFetch) =>
  (await checkDay(country, iso, fetchFn)) as DayOk;

let calls = 0;
const fakeFetch = (async (url: string | URL) => {
  calls++;
  const key = String(url).split("PublicHolidays/")[1];
  return key in DATA ? Response.json(DATA[key]) : new Response("Not Found", { status: 404 });
}) as typeof fetch;

beforeEach(() => {
  clearHolidayCache();
  calls = 0;
});

test("święta: 3 października w Niemczech to święto, następny dzień roboczy to poniedziałek 5.10", async () => {
  const result = await day("DE", "2026-10-03");
  assert.equal(result.dzienRoboczy, false);
  assert.equal(result.powod, "święto");
  assert.equal(result.swieto?.nazwa, "Tag der Deutschen Einheit");
  assert.deepEqual(result.najblizszyDzienRoboczy, { data: "2026-10-05", dzienTygodnia: "poniedziałek" });
});

test("święta: Wigilia 2026 w Polsce wolna; po świętach i weekendzie dzień roboczy to poniedziałek 28.12", async () => {
  const result = await day("PL", "2026-12-24");
  assert.equal(result.swieto?.nazwa, "Wigilia Bożego Narodzenia");
  assert.equal(result.najblizszyDzienRoboczy?.data, "2026-12-28");
});

test("święta: przejście przez Nowy Rok dociąga święta kolejnego roku", async () => {
  // 31.12.2026 czwartek roboczy; od 1.01.2027 (piątek, Nowy Rok) → weekend → 4.01 poniedziałek
  assert.equal(await nextWorkingDay("PL", "2027-01-01", fakeFetch), "2027-01-04");
});

test("święta: zwykły dzień roboczy i weekend", async () => {
  const workday = await day("PL", "2026-12-16");
  assert.equal(workday.dzienRoboczy, true);
  assert.equal(workday.powod, null);
  const saturday = await day("PL", "2026-11-14");
  assert.equal(saturday.powod, "weekend");
  assert.equal(saturday.najblizszyDzienRoboczy?.data, "2026-11-16");
});

test("święta: regionalne święto nie blokuje dnia roboczego, ale jest wymienione", async () => {
  const result = await day("DE", "2026-10-30"); // piątek przed Reformationstag (sobota)
  assert.equal(result.dzienRoboczy, true);
  const reformation = await day("DE", "2026-10-31");
  assert.equal(reformation.powod, "weekend"); // sobota, a święto tylko w części landów
  assert.deepEqual(reformation.swietaRegionalne, [{ nazwa: "Reformationstag", regiony: ["DE-BB", "DE-SN"] }]);
});

test("święta: cache — ten sam kraj i rok pobierany tylko raz", async () => {
  await day("PL", "2026-11-11");
  await day("PL", "2026-11-12");
  await Promise.all([getHolidays("PL", 2026, fakeFetch), getHolidays("PL", 2026, fakeFetch)]);
  assert.equal(calls, 1);
});

test("święta: awaria API → czytelny komunikat, a nieudane pobranie nie zostaje w cache", async (t) => {
  t.mock.method(console, "error", () => {});
  const offline = (async () => {
    throw new TypeError("fetch failed");
  }) as typeof fetch;
  const result = await checkDay("PL", "2026-11-11", offline);
  assert.match(String((result as { blad?: string }).blad), /nie odpowiada/);
  assert.equal((await day("PL", "2026-11-11")).dzienRoboczy, false);
});

test("święta: model nie może podać kraju spoza listy ani złej daty", () => {
  const schema = swietaWKraju.inputSchema as unknown as { safeParse: (v: unknown) => { success: boolean } };
  assert.equal(schema.safeParse({ data: "2026-10-03", kraj: "DE" }).success, true);
  assert.equal(schema.safeParse({ data: "2026-10-03", kraj: "XX" }).success, false);
  assert.equal(schema.safeParse({ data: "3 października", kraj: "DE" }).success, false);
});

test("łańcuch: agent liczy termin dataZaDni, potem sprawdza go w swietaWKraju", async (t) => {
  t.mock.method(globalThis, "fetch", fakeFetch);
  const usage = {
    inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
    outputTokens: { total: 5, text: 5, reasoning: undefined },
  };
  let target = "";
  let step = 0;
  const model = new MockLanguageModelV4({
    doGenerate: async ({ prompt }) => {
      step++;
      if (step === 1) {
        return { content: [{ type: "tool-call", toolCallId: "1", toolName: "dataZaDni", input: JSON.stringify({ liczbaDni: 30 }) }],
          finishReason: { unified: "tool-calls", raw: "tool_calls" }, usage, warnings: [] };
      }
      if (step === 2) {
        // Łańcuch: data z wyniku dataZaDni musi już być w kontekście modelu, zanim zapyta o święta.
        target = addDaysWarsaw(30).data;
        assert.ok(JSON.stringify(prompt).includes(target), "wynik dataZaDni w kontekście");
        return { content: [{ type: "tool-call", toolCallId: "2", toolName: "swietaWKraju", input: JSON.stringify({ data: target, kraj: "PL" }) }],
          finishReason: { unified: "tool-calls", raw: "tool_calls" }, usage, warnings: [] };
      }
      return { content: [{ type: "text", text: "Gotowe." }], finishReason: { unified: "stop", raw: "stop" }, usage, warnings: [] };
    },
  });
  const result = await generateText({
    model,
    instructions: STUDIO_NOVA_INSTRUCTIONS,
    prompt: "Oferta ważna 30 dni — czy to dzień roboczy?",
    tools: { dataZaDni, swietaWKraju },
    stopWhen: isStepCount(5),
  });
  const used = result.steps.flatMap((s) => s.toolResults.map((r) => r.toolName));
  assert.deepEqual(used, ["dataZaDni", "swietaWKraju"]);
  const check = result.steps[1].toolResults[0].output as { data: string };
  assert.equal(check.data, target);
});

test("instrukcja: terminy sprawdzane w swietaWKraju, „za N dni” najpierw przez dataZaDni", () => {
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /swietaWKraju/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /najpierw policz go dataZaDni/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /tylko o datę albo dzień tygodnia[^\n]*bez swietaWKraju/);
});
