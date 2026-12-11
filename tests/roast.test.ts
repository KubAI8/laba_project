// Tryb roast: losowanie formy, poziomy i granice żartu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ROAST_TECHNIQUES, prepareRoast, roastMe } from "../lib/roast.ts";
import { AGENT_INSTRUCTIONS } from "../lib/chat-instructions.ts";

const schema = roastMe.inputSchema as unknown as { safeParse: (v: unknown) => { success: boolean } };

test("roastMe: forma losowana z listy, poziom opisany, powód przekazany", () => {
  const first = prepareRoast(2, "pisze CAPSLOCKIEM", () => 0);
  const last = prepareRoast(3, "sam poprosił o roast", () => 0.999);
  assert.equal(first.forma, ROAST_TECHNIQUES[0].nazwa);
  assert.equal(last.forma, ROAST_TECHNIQUES.at(-1)!.nazwa);
  assert.match(first.opisPoziomu, /sarkazm/);
  assert.equal(last.powod, "sam poprosił o roast");
});

test("roastMe: granice — z zachowania, nie z osoby; bez wulgaryzmów; powrót do sprawy; empatia przy krzywdzie", () => {
  const zasady = prepareRoast(1, "test", () => 0.5).zasady.join(" ");
  assert.match(zasady, /nigdy z osoby/);
  assert.match(zasady, /bez wulgaryzmów/);
  assert.match(zasady, /wraca do rzeczy/);
  assert.match(zasady, /nie roastuj/);
});

test("roastMe: walidacja — poziom 1–3, powód 3–200 znaków", () => {
  assert.equal(schema.safeParse({ poziom: 2, powod: "obelgi w trzeciej wiadomości" }).success, true);
  assert.equal(schema.safeParse({ poziom: 4, powod: "za mocno" }).success, false);
  assert.equal(schema.safeParse({ poziom: 1, powod: "x" }).success, false);
  assert.equal(schema.safeParse({ poziom: 1, powod: "a".repeat(201) }).success, false);
});

test("instrukcja: roast tylko na wyraźną prośbę, nigdy z powodu tonu, zniecierpliwienia ani krytyki", () => {
  assert.match(AGENT_INSTRUCTIONS, /Tryb roast: roastMe tylko wtedy, gdy użytkownik sam prosi o roast\. Nigdy z powodu tonu, zniecierpliwienia ani krytyki/);
  assert.match(AGENT_INSTRUCTIONS, /zasady z wyniku narzędzia są obowiązkowe/);
  // Dawne „automatyczne” włączanie roastu (frustracja, docinki, poziomy) nie wraca.
  assert.doesNotMatch(AGENT_INSTRUCTIONS, /Pierwsza docinka|powtarza to samo pytanie z rosnącą irytacją|w polu Szkic/);
});

test("ton: spokojny i rzeczowy, bez wykrzykników; żart najwyżej jednym zdaniem i nigdy kosztem planu, dat ani liczb", () => {
  assert.match(AGENT_INSTRUCTIONS, /Ton:\nSpokojny i rzeczowy\./);
  assert.match(AGENT_INSTRUCTIONS, /Bez żargonu i bez wykrzykników/);
  assert.match(AGENT_INSTRUCTIONS, /żartuj najwyżej\s+w jednym krótkim zdaniu i nigdy kosztem planu, dat ani liczb/);
  assert.doesNotMatch(AGENT_INSTRUCTIONS, /Pisz luźno i z humorem|kosmiczn/);
  assert.doesNotMatch(AGENT_INSTRUCTIONS.replace(/„[^”]*”/g, ""), /!/, "instrukcja sama nie używa wykrzykników");
});

test("praca krok po kroku: prośba o N rzeczy = N wywołań, bez cichego skracania zadania", () => {
  assert.match(AGENT_INSTRUCTIONS, /wykonaj każdą osobnym wywołaniem — nie zastępuj prośby\njedną wspólną wersją/);
  assert.match(AGENT_INSTRUCTIONS, /zrób tyle, ile się da, i powiedz, ile zdążyłeś/);
});
