import { test } from "node:test";
import assert from "node:assert/strict";
import { calculatePrice, policzCene } from "../lib/price.ts";
import { STUDIO_NOVA_INSTRUCTIONS } from "../lib/chat-instructions.ts";

// policzCene to ogólny kalkulator: cenę jednostkową i jej rodzaj (netto/brutto) agent bierze z bazy wiedzy.

test("policzCene (cena brutto 150 zł): 8 sztuk to 1200 zł brutto", () => {
  assert.equal(calculatePrice(8, 150, "brutto").sumaBruttoPLN, 1200);
});

test("policzCene (cena brutto 150 zł): jedna sztuka = 121,95 netto + 28,05 VAT = 150 brutto", () => {
  assert.deepEqual(calculatePrice(1, 150, "brutto").zaSztuke, { nettoPLN: 121.95, vatPLN: 28.05, bruttoPLN: 150 });
});

test("policzCene (cena brutto): 7 sztuk — VAT z sumy brutto, nie z pojedynczych sztuk", () => {
  const price = calculatePrice(7, 150, "brutto");
  assert.equal(price.sumaBruttoPLN, 1050);
  assert.equal(price.sumaVatPLN, 196.34);
  assert.equal(price.sumaNettoPLN, 853.66); // 7 × 121,95 dałoby 853,65 — typowy błąd zaokrągleń
});

test("policzCene (cena brutto): netto + VAT zawsze daje dokładnie brutto (1–100 sztuk)", () => {
  for (let n = 1; n <= 100; n++) {
    const { sumaNettoPLN, sumaVatPLN, sumaBruttoPLN } = calculatePrice(n, 150, "brutto");
    assert.equal(Math.round((sumaNettoPLN + sumaVatPLN) * 100), Math.round(sumaBruttoPLN * 100), `n=${n}`);
  }
});

test("policzCene (cena netto 490 zł): 3 sztuki = 1470 netto + 338,10 VAT = 1808,10 brutto", () => {
  const price = calculatePrice(3, 490, "netto");
  assert.deepEqual(price.zaSztuke, { nettoPLN: 490, vatPLN: 112.7, bruttoPLN: 602.7 });
  assert.equal(price.sumaNettoPLN, 1470);
  assert.equal(price.sumaVatPLN, 338.1);
  assert.equal(price.sumaBruttoPLN, 1808.1);
});

test("policzCene (cena netto): VAT z sumy netto, nie z pojedynczych sztuk", () => {
  const price = calculatePrice(7, 10.01, "netto");
  assert.equal(price.sumaNettoPLN, 70.07);
  assert.equal(price.sumaVatPLN, 16.12); // 7 × 0,23 zł (VAT od 10,01) dałoby 16,10 — typowy błąd zaokrągleń
  assert.equal(price.sumaBruttoPLN, 86.19);
});

test("policzCene (cena netto): netto + VAT zawsze daje dokładnie brutto (1–100 sztuk)", () => {
  for (let n = 1; n <= 100; n++) {
    const { sumaNettoPLN, sumaVatPLN, sumaBruttoPLN } = calculatePrice(n, 490, "netto");
    assert.equal(Math.round((sumaNettoPLN + sumaVatPLN) * 100), Math.round(sumaBruttoPLN * 100), `n=${n}`);
  }
});

test("policzCene: cena jednostkowa i jej rodzaj są wymagane — kalkulator niczego nie zgaduje", () => {
  const schema = policzCene.inputSchema as unknown as { safeParse: (value: unknown) => { success: boolean } };
  assert.equal(schema.safeParse({ ilosc: 3 }).success, false);
  assert.equal(schema.safeParse({ ilosc: 3, cenaJednostkowaPLN: 150 }).success, false);
  assert.equal(schema.safeParse({ ilosc: 3, cenaJednostkowaPLN: 150, rodzajCeny: "brutto" }).success, true);
});

test("instrukcja: wycena — najpierw cena z bazy wiedzy, potem policzCene; brak ceny = bez wymyślania", () => {
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /więcej niż jedną sztukę[^]*searchKnowledge[^]*policzCene/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /Gdy bazy nie ma ceny[^]*nie wymyślaj jej i nie licz/);
});
