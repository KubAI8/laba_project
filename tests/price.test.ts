import { test } from "node:test";
import assert from "node:assert/strict";
import { calculatePrice, policzCene } from "../lib/price.ts";
import { STUDIO_NOVA_INSTRUCTIONS } from "../lib/chat-instructions.ts";

// policzCene to ogólny kalkulator: cenę jednostkową, jej rodzaj (netto/brutto) i stawkę VAT agent bierze z bazy wiedzy.
// Bez stawki VAT niczego nie rozbija (nie zgaduje).

const loose = (value: object) => value as Record<string, any>;

test("policzCene (cena brutto 150 zł, VAT 23%): 8 sztuk to 1200 zł brutto", () => {
  assert.equal(loose(calculatePrice(8, 150, "brutto", 23)).sumaBruttoPLN, 1200);
});

test("policzCene (cena brutto 150 zł, VAT 23%): jedna sztuka = 121,95 netto + 28,05 VAT = 150 brutto", () => {
  assert.deepEqual(loose(calculatePrice(1, 150, "brutto", 23)).zaSztuke, { nettoPLN: 121.95, vatPLN: 28.05, bruttoPLN: 150 });
});

test("policzCene (cena brutto, VAT 23%): 7 sztuk — VAT z sumy brutto, nie z pojedynczych sztuk", () => {
  const price = loose(calculatePrice(7, 150, "brutto", 23));
  assert.equal(price.sumaBruttoPLN, 1050);
  assert.equal(price.sumaVatPLN, 196.34);
  assert.equal(price.sumaNettoPLN, 853.66); // 7 × 121,95 dałoby 853,65 — typowy błąd zaokrągleń
});

test("policzCene (cena brutto, VAT 23%): netto + VAT zawsze daje dokładnie brutto (1–100 sztuk)", () => {
  for (let n = 1; n <= 100; n++) {
    const { sumaNettoPLN, sumaVatPLN, sumaBruttoPLN } = loose(calculatePrice(n, 150, "brutto", 23));
    assert.equal(Math.round((sumaNettoPLN + sumaVatPLN) * 100), Math.round(sumaBruttoPLN * 100), `n=${n}`);
  }
});

test("policzCene (cena netto 490 zł, VAT 23%): 3 sztuki = 1470 netto + 338,10 VAT = 1808,10 brutto", () => {
  const price = loose(calculatePrice(3, 490, "netto", 23));
  assert.deepEqual(price.zaSztuke, { nettoPLN: 490, vatPLN: 112.7, bruttoPLN: 602.7 });
  assert.equal(price.sumaNettoPLN, 1470);
  assert.equal(price.sumaVatPLN, 338.1);
  assert.equal(price.sumaBruttoPLN, 1808.1);
});

test("policzCene (cena netto, VAT 23%): VAT z sumy netto, nie z pojedynczych sztuk", () => {
  const price = loose(calculatePrice(7, 10.01, "netto", 23));
  assert.equal(price.sumaNettoPLN, 70.07);
  assert.equal(price.sumaVatPLN, 16.12); // 7 × 0,23 zł (VAT od 10,01) dałoby 16,10 — typowy błąd zaokrągleń
  assert.equal(price.sumaBruttoPLN, 86.19);
});

test("policzCene (cena netto, VAT 23%): netto + VAT zawsze daje dokładnie brutto (1–100 sztuk)", () => {
  for (let n = 1; n <= 100; n++) {
    const { sumaNettoPLN, sumaVatPLN, sumaBruttoPLN } = loose(calculatePrice(n, 490, "netto", 23));
    assert.equal(Math.round((sumaNettoPLN + sumaVatPLN) * 100), Math.round(sumaBruttoPLN * 100), `n=${n}`);
  }
});

test("policzCene: stawka VAT pochodzi z bazy — 8%, 5% i 0% („bez VAT”), a nie z kodu", () => {
  assert.deepEqual(loose(calculatePrice(1, 108, "brutto", 8)).zaSztuke, { nettoPLN: 100, vatPLN: 8, bruttoPLN: 108 });
  assert.deepEqual(loose(calculatePrice(1, 100, "netto", 8)).zaSztuke, { nettoPLN: 100, vatPLN: 8, bruttoPLN: 108 });
  assert.deepEqual(loose(calculatePrice(2, 105, "brutto", 5)).zaSztuke, { nettoPLN: 100, vatPLN: 5, bruttoPLN: 105 });
  for (const kind of ["brutto", "netto"] as const) {
    const free = loose(calculatePrice(3, 150, kind, 0));
    assert.equal(free.stawkaVat, "0%");
    assert.deepEqual([free.sumaNettoPLN, free.sumaVatPLN, free.sumaBruttoPLN], [450, 0, 450], `${kind} przy 0%`);
    assert.match(free.uwaga, /bez VAT/);
  }
  assert.equal(loose(calculatePrice(1, 150, "brutto", 23)).stawkaVat, "23%");
});

test("policzCene: gdy bazie nie ma stawki VAT, niczego nie rozbija — suma w formie z bazy i polecenie „nie zgaduj”", () => {
  for (const [kind, expected] of [["brutto", 450], ["netto", 450]] as const) {
    const price = loose(calculatePrice(3, 150, kind));
    assert.equal(price.stawkaVat, null);
    assert.equal(price.sumaPLN, expected);
    assert.equal(price.rodzajCeny, kind);
    for (const key of ["sumaNettoPLN", "sumaVatPLN", "sumaBruttoPLN", "zaSztuke"]) assert.ok(!(key in price), `${kind}: brak pola ${key}`);
    assert.match(price.uwaga, /W bazie nie podano stawki VAT[\s\S]*Nie podawaj drugiej formy ani nie zgaduj stawki/);
  }
});

test("policzCene: ilość, cena i jej rodzaj są wymagane, stawka VAT jest opcjonalna i mieści się w 0–100%", () => {
  const schema = policzCene.inputSchema as unknown as { safeParse: (value: unknown) => { success: boolean } };
  assert.equal(schema.safeParse({ ilosc: 3 }).success, false);
  assert.equal(schema.safeParse({ ilosc: 3, cenaJednostkowaPLN: 150 }).success, false);
  assert.equal(schema.safeParse({ ilosc: 3, cenaJednostkowaPLN: 150, rodzajCeny: "brutto" }).success, true, "bez stawki — można");
  assert.equal(schema.safeParse({ ilosc: 3, cenaJednostkowaPLN: 150, rodzajCeny: "brutto", stawkaVatProc: 23 }).success, true);
  assert.equal(schema.safeParse({ ilosc: 3, cenaJednostkowaPLN: 150, rodzajCeny: "brutto", stawkaVatProc: 0 }).success, true);
  assert.equal(schema.safeParse({ ilosc: 3, cenaJednostkowaPLN: 150, rodzajCeny: "brutto", stawkaVatProc: -1 }).success, false);
  assert.equal(schema.safeParse({ ilosc: 3, cenaJednostkowaPLN: 150, rodzajCeny: "brutto", stawkaVatProc: 150 }).success, false);
});

test("instrukcja: wycena — cena, rodzaj i stawka VAT z bazy naraz w jednym kroku, potem policzCene; brak stawki = bez zgadywania", () => {
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /więcej niż jedną sztukę[^]*searchKnowledge[^]*policzCene/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /oraz stawkę VAT\. Szukaj ich naraz, w jednym kroku: jedno zapytanie o cenę, drugie o stawkę\s+VAT i rodzaj cen/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /stawkaVatProc \(dokładnie jak w bazie, np\. 23, 8 albo 0 dla „bez VAT”\)/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /Gdy bazie nie ma stawki VAT, pomiń stawkaVatProc[^]*nie zgaduj\s+stawki ani drugiej formy/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /Gdy bazy nie ma ceny[^]*nie wymyślaj jej i nie licz/);
  assert.doesNotMatch(STUDIO_NOVA_INSTRUCTIONS, /VAT 23%/, "stawka nie jest wpisana w instrukcji — pochodzi z bazy");
});
