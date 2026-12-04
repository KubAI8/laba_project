// Koszt odpowiedzi: odczyt z OpenRouter, przeliczenie na PLN, sumowanie kroków i obrazów.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createCostMeter, getUsdPlnRate, readOpenRouterCost } from "../lib/cost.ts";
import { formatCost, formatTokens } from "../lib/cost-format.ts";
import { createChatMetadata } from "../lib/step-limit.ts";

test("koszt: odczyt z providerMetadata.openrouter.usage.cost, brak = 0", () => {
  assert.equal(readOpenRouterCost({ openrouter: { usage: { cost: 0.00123 } } }), 0.00123);
  assert.equal(readOpenRouterCost(undefined), 0);
  assert.equal(readOpenRouterCost({ openrouter: { usage: { cost: "dużo" } } }), 0);
});

test("format: centy (¢) poniżej dolara, dolary ($) od dolara w górę", () => {
  assert.equal(formatCost(0.001), "0.10¢"); // $0.001 = 0,1 centa
  assert.equal(formatCost(0.0001), "0.010¢"); // poniżej 0,1¢ — więcej miejsc po przecinku
  assert.equal(formatCost(0.5), "50.00¢");
  assert.equal(formatCost(0.9999), "99.99¢");
  assert.equal(formatCost(1), "$1.00");
  assert.equal(formatCost(2.345), "$2.35");
  assert.equal(formatCost(0), "0.000¢");
  assert.match(formatTokens(1830), /^⬡ 1\s?830$/); // separator tysięcy zależy od wersji ICU
  assert.equal(formatTokens(1), "⬡ 1");
});

test("metadane: koszt i tokeny sumują się po krokach i obrazie z narzędzia", () => {
  const metadata = createChatMetadata(5, { now: () => 1, usdPln: 4 });
  metadata({ part: { type: "start" } });
  metadata({ part: { type: "finish-step", usage: { totalTokens: 1000 }, providerMetadata: { openrouter: { usage: { cost: 0.001 } } } } });
  metadata({ part: { type: "tool-result", toolName: "generujObraz", output: { costUsd: 0.04, tokens: 1290 } } });
  metadata({ part: { type: "finish-step", usage: { totalTokens: 500 }, providerMetadata: { openrouter: { usage: { cost: 0.0005 } } } } });
  const end = metadata({ part: { type: "finish" } }) as { cost: { costUsd: number; tokens: number; usdPln: number } };
  assert.ok(Math.abs(end.cost.costUsd - 0.0415) < 1e-12);
  assert.equal(end.cost.tokens, 2790);
  assert.equal(end.cost.usdPln, 4);
});

test("kurs USD/PLN: jedno zapytanie do NBP na dzień, potem pamięć", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ code: "USD", currency: "dolar amerykański", rates: [{ effectiveDate: "2026-11-16", mid: 4.0007 }] }),
  );
  assert.equal(await getUsdPlnRate("2099-01-01"), 4.0007);
  assert.equal(await getUsdPlnRate("2099-01-01"), 4.0007);
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("kurs USD/PLN: NBP nie odpowiada → zostaje ostatni znany kurs", async (t) => {
  t.mock.method(globalThis, "fetch", async () => {
    throw new TypeError("fetch failed");
  });
  assert.equal(await getUsdPlnRate("2099-01-02"), 4.0007);
});

test("licznik kosztów: sumuje to, co podaje OpenRouter, ze wszystkich zapytań; brak kosztu nie jest zgadywany", async () => {
  const replies = [{ usage: { cost: 0.001, total_tokens: 100 } }, { usage: { total_tokens: 7 } }, { nic: true }];
  let i = 0;
  const meter = createCostMeter(async () => new Response(JSON.stringify(replies[i++])));
  for (let n = 0; n < 3; n++) await (await meter.fetch("https://x.example")).json();
  assert.deepEqual(meter.spent(), { costUsd: 0.001, tokens: 107 });
});

test("czat: embeddingi wyszukiwań doliczają się do kosztu odpowiedzi", () => {
  const metadata = createChatMetadata(5, { now: () => 1, extra: () => ({ costUsd: 0.002, tokens: 10 }) });
  const done = metadata({ part: { type: "finish" } }) as { cost: { costUsd: number; tokens: number } };
  assert.deepEqual([done.cost.costUsd, done.cost.tokens], [0.002, 10]);
});
