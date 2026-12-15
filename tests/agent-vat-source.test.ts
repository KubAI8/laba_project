// Poprawka z testów na żywo (15.12.2026): agent pominął netto, bo stawka VAT („z VAT 23%”) jest w bazie w innym fragmencie niż cena
// („121,95 zł netto + 28,05 zł VAT”). Instrukcja ma pozwalać wziąć stawkę z ogólnego zdania i przepisać netto z fragmentu ceny,
// a jednocześnie dalej zakazywać zgadywania, gdy w bazie nie ma ani stawki, ani kwot.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AGENT_INSTRUCTIONS } from "../lib/chat-instructions.ts";
import { calculatePrice } from "../lib/price.ts";

test("instrukcja: stawka VAT może pochodzić z ogólnego zdania w bazie, nie tylko z fragmentu z ceną", () => {
  assert.match(AGENT_INSTRUCTIONS, /Stawkę VAT bierz z każdego miejsca w bazie, nie tylko z fragmentu z ceną/);
  assert.match(AGENT_INSTRUCTIONS, /ceny w złotych brutto\s+\(z VAT \[stawka\]%\)/);
  assert.doesNotMatch(AGENT_INSTRUCTIONS, /VAT 23%/, "stawka i kwoty firmy nie są wpisane w instrukcji — pochodzą z bazy");
  assert.doesNotMatch(AGENT_INSTRUCTIONS, /\d[\d\s.,]*\s?zł/);
});

test("instrukcja: gdy fragment ceny podaje netto i VAT, agent przepisuje je z bazy", () => {
  assert.match(AGENT_INSTRUCTIONS, /sam podaje kwotę netto i VAT/);
  assert.match(AGENT_INSTRUCTIONS, /podaj klientowi netto oraz brutto — to nie jest zgadywanie/);
});

test("zakaz zgadywania zostaje: bez stawki w bazie narzędzie nie rozbija kwoty, a instrukcja każe napisać, że jej brakuje", () => {
  assert.match(AGENT_INSTRUCTIONS, /Gdy bazie nie ma stawki VAT, pomiń stawkaVatProc/);
  assert.match(AGENT_INSTRUCTIONS, /nie zgaduj\s+stawki/);
  const price = calculatePrice(6, 150, "brutto");
  assert.equal(price.stawkaVat, null);
  assert.equal(price.sumaPLN, 900);
});

test("policzCene ze stawką 23% z bazy: jedna konsultacja 150 zł brutto = 121,95 netto + 28,05 VAT (jak w cenniku)", () => {
  const price = calculatePrice(1, 150, "brutto", 23);
  assert.equal(price.stawkaVat, "23%");
  assert.equal(price.sumaNettoPLN, 121.95);
  assert.equal(price.sumaVatPLN, 28.05);
});
