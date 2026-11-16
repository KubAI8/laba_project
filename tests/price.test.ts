import { test } from "node:test";
import assert from "node:assert/strict";
import { calculatePrice } from "../lib/price.ts";
import { STUDIO_NOVA_RULES } from "../lib/studio-nova.ts";

test("policzCene: 8 konsultacji to 1200 zł brutto", () => {
  assert.equal(calculatePrice(8).sumaBruttoPLN, 1200);
});

test("policzCene: cena w zasadach i w kalkulatorze jest ta sama", () => {
  assert.match(STUDIO_NOVA_RULES, new RegExp(`kosztuje ${calculatePrice(1).cenaZaKonsultacjePLN} zł brutto`));
});
