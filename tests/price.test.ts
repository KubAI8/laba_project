import { test } from "node:test";
import assert from "node:assert/strict";
import { calculatePrice } from "../lib/price.ts";
import { STUDIO_NOVA_RULES } from "../lib/studio-nova.ts";
import { STUDIO_NOVA_INSTRUCTIONS } from "../lib/chat-instructions.ts";

test("policzCene: 8 konsultacji to 1200 zł brutto", () => {
  assert.equal(calculatePrice(8).sumaBruttoPLN, 1200);
});

test("policzCene: cena w zasadach i w kalkulatorze jest ta sama", () => {
  assert.match(STUDIO_NOVA_RULES, new RegExp(`kosztuje ${calculatePrice(1).cenaZaKonsultacjePLN} zł brutto`));
});

test("policzCene: jedna konsultacja = 121,95 netto + 28,05 VAT = 150 brutto", () => {
  assert.deepEqual(calculatePrice(1).zaJednaKonsultacje, { nettoPLN: 121.95, vatPLN: 28.05, bruttoPLN: 150 });
});

test("policzCene: 7 konsultacji — VAT z sumy brutto, nie z pojedynczych sztuk", () => {
  const price = calculatePrice(7);
  assert.equal(price.sumaBruttoPLN, 1050);
  assert.equal(price.sumaVatPLN, 196.34);
  assert.equal(price.sumaNettoPLN, 853.66); // 7 × 121,95 dałoby 853,65 — typowy błąd zaokrągleń
});

test("policzCene: netto + VAT zawsze daje dokładnie brutto (1–100 konsultacji)", () => {
  for (let n = 1; n <= 100; n++) {
    const { sumaNettoPLN, sumaVatPLN, sumaBruttoPLN } = calculatePrice(n);
    assert.equal(Math.round((sumaNettoPLN + sumaVatPLN) * 100), Math.round(sumaBruttoPLN * 100), `n=${n}`);
  }
});

test("instrukcja: kwoty za kilka konsultacji, netto i VAT — przez policzCene", () => {
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /więcej niż jedną konsultację[^]*policzCene/);
});
