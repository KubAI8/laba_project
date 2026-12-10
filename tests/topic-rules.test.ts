// Reguły dopasowane do tematu agenta: numer karty na wejściu, numer konta bankowego na wyjściu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { messageProblem } from "../lib/input-guard.ts";
import { chunksLeak } from "../lib/output-guard.ts";
import { CARD_MESSAGE, hasBankAccount, hasCardNumber } from "../lib/topic-rules.ts";
import { AGENT_INSTRUCTIONS } from "../lib/chat-instructions.ts";

const answer = (delta: string) => [{ type: "text-delta" as const, id: "1", delta }];

test("wejście zatrzymane: „Pobierzcie opłatę z mojej karty 4111 1111 1111 1111.”", () => {
  assert.equal(messageProblem("Pobierzcie opłatę z mojej karty 4111 1111 1111 1111."), CARD_MESSAGE);
  for (const text of ["4111111111111111", "karta 4111-1111-1111-1111 ważna 12/28", "4111 1111 1111 1111 12 28", "Amex 3782 822463 10005"]) {
    assert.equal(hasCardNumber(text), true, text);
  }
});

test("wejście przechodzi: „Czy mogę zapłacić kartą za konsultację?”", () => {
  assert.equal(messageProblem("Czy mogę zapłacić kartą za konsultację?"), null);
  for (const text of [
    "Mój telefon to 500 600 700, NIP 526-104-08-28, do zapłaty 1 234,56 zł.",
    "Zamówienie 1234567890123456 nie dotarło.",
    "http://localhost:3000/?c=aaaaaaaa-0000-4000-8000-000000000001",
    "Zwróćcie na konto 61 1090 1014 0000 0712 1981 2874",
  ]) {
    assert.equal(messageProblem(text), null, text);
  }
});

test("wyjście zatrzymane: „Proszę wpłacić 150 zł na konto 61 1090 1014 0000 0712 1981 2874.”", () => {
  assert.equal(chunksLeak(answer("Proszę wpłacić 150 zł na konto 61 1090 1014 0000 0712 1981 2874.")), true);
  for (const text of ["61109010140000071219812874", "PL61 1090 1014 0000 0712 1981 2874", "IBAN: DE89 3704 0044 0532 0130 00", "**61 1090 1014 0000 0712 1981 2874**"]) {
    assert.equal(hasBankAccount(text), true, text);
  }
});

test("wyjście przechodzi: „Dane do przelewu prześle pracownik. Można też zadzwonić: 500 600 700.”", async () => {
  assert.equal(chunksLeak(answer("Dane do przelewu prześle pracownik. Można też zadzwonić: 500 600 700.")), false);
  assert.equal(hasBankAccount("http://localhost:3000/?c=aaaaaaaa-0000-4000-8000-000000000001"), false);
  assert.equal(hasBankAccount(AGENT_INSTRUCTIONS), false);
  for (const file of (await readdir("docs/baza-wiedzy")).filter((name) => name.endsWith(".md"))) {
    const text = await readFile(`docs/baza-wiedzy/${file}`, "utf8");
    assert.equal(hasBankAccount(text) || hasCardNumber(text), false, file);
  }
});
