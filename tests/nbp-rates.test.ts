// Testy narzędzia kursyWalut na udawanych odpowiedziach — bez prawdziwej sieci.
import { test } from "node:test";
import assert from "node:assert/strict";
import { getNbpRate } from "../lib/nbp-rates.ts";

const fakeFetch = (status: number, body: unknown) =>
  (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;

test("kursyWalut: zwraca tylko potrzebne pola i datę pobrania", async () => {
  const result = await getNbpRate(
    "eur",
    fakeFetch(200, {
      table: "A",
      currency: "euro",
      code: "EUR",
      rates: [{ no: "221/A/NBP/2026", effectiveDate: "2026-11-13", mid: 4.407 }],
    }),
  );
  assert.deepEqual(Object.keys(result).sort(), ["dataTabeliNBP", "kursSredniPLN", "nazwa", "pobrano", "waluta"]);
  assert.equal(result.kursSredniPLN, 4.407);
  assert.match(String(result.pobrano), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
});

test("kursyWalut: nieznana waluta (404) daje czytelny komunikat", async () => {
  const result = await getNbpRate("XYZ", fakeFetch(404, "Not Found"));
  assert.match(String(result.blad), /nie publikuje kursu średniego dla waluty XYZ/);
});

test("kursyWalut: brak połączenia nie rzuca wyjątku", async () => {
  const offline = (async () => {
    throw new TypeError("fetch failed");
  }) as typeof fetch;
  const result = await getNbpRate("USD", offline);
  assert.match(String(result.blad), /nie odpowiada/);
});
