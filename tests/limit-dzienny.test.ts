// Dzienny limit tokenów i alert 80%. Bez wywoływania modelu i bez prawdziwej bazy.
// Uruchomienie: node --test tests/limit-dzienny.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { consumeQuota, dailyTokenLimit } from "../lib/rate-limit.ts";
import { loadSecurityReport } from "../lib/security-report.ts";
import { formatWarsaw, untilReset } from "../lib/warsaw-time.ts";
import { fakeUsage, type UsageRow } from "./fake-usage.ts";

const LIMIT = dailyTokenLimit(""); // brak zmiennej = próg domyślny
const MINUTE = 60_000;
const konto = { id: "konto-a", email: "a@example.com" };
const wiersz = (id: number, iso: string, tokens: number, user = konto.id): UsageRow => ({
  id, user_id: user, user_email: `${user}@example.com`, created_at: new Date(iso).toISOString(), input_tokens: tokens, output_tokens: 0,
});

function setup(rows: UsageRow[], start: string) {
  let now = Date.parse(start);
  const { db } = fakeUsage(rows, { clock: () => now });
  return {
    rows,
    call: () => consumeQuota(db, konto, "/api/agent", "model", 50, now, LIMIT),
    wait: (ms: number) => (now += ms),
  };
}

test("zużycie z wczoraj nie liczy się do dzisiejszego limitu", async () => {
  // 23:59 czasu polskiego 10.12 — a sprawdzamy 11.12 w południe.
  const { call } = setup([wiersz(1, "2026-12-10T22:59:00Z", 50_000)], "2026-12-11T11:00:00Z");
  assert.equal((await call()).ok, true);
});

test("o północy czasu polskiego limit się odnawia", async () => {
  const { call, wait } = setup([wiersz(1, "2026-12-10T12:00:00Z", 50_000)], "2026-12-10T22:59:00Z");
  assert.equal((await call()).ok, false, "o 23:59 jeszcze blokada");
  wait(2 * MINUTE);
  assert.equal((await call()).ok, true, "o 00:01 znów wolno");
});

test("9999 tokenów przechodzi, przy 10000 kolejne wywołanie jest odrzucane", async () => {
  assert.equal(LIMIT, 10_000);
  assert.equal((await setup([wiersz(1, "2026-12-11T08:00:00Z", 9_999)], "2026-12-11T11:00:00Z").call()).ok, true);

  const { call, rows } = setup([wiersz(1, "2026-12-11T08:00:00Z", 10_000)], "2026-12-11T11:00:00Z");
  const odmowa = await call();
  assert.equal(odmowa.ok === false && odmowa.status, 429);
  assert.equal(odmowa.ok === false && odmowa.kind, "limit dzienny");
  assert.equal(rows.length, 1, "odrzucone wywołanie nie dopisuje wiersza");
});

test("alert w panelu od 80% limitu: 7999 jeszcze nie, 8000 już tak", async () => {
  const now = Date.parse("2026-12-11T11:00:00Z");
  const { db } = fakeUsage(
    [wiersz(1, "2026-12-11T08:00:00Z", 7_999, "prawie"), wiersz(2, "2026-12-11T08:00:00Z", 8_000, "prog"), wiersz(3, "2026-12-10T12:00:00Z", 90_000, "wczoraj")],
    { clock: () => now },
  );
  const report = await loadSecurityReport(db, now, LIMIT);
  assert.deepEqual(report.nearLimit, [{ email: "prog@example.com", tokens: 8_000, percent: 80 }]);
});

test("panel: początek dnia to 00:00 czasu polskiego i czas do odnowienia, także w dniu zmiany czasu", async () => {
  for (const [teraz, poczatek, zostalo] of [
    ["2026-12-11T11:00:00Z", "11.12.2026, 00:00:00", "12 godz. 0 min"],
    ["2026-03-29T12:00:00Z", "29.03.2026, 00:00:00", "10 godz. 0 min"],
  ]) {
    const now = Date.parse(teraz);
    const report = await loadSecurityReport(fakeUsage([], { clock: () => now }).db, now, LIMIT);
    assert.equal(formatWarsaw(report.day.since), poczatek);
    assert.equal(report.day.left, zostalo);
    assert.equal(untilReset(now).text, zostalo);
  }
});
