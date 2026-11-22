// Tryb roast: losowanie formy, poziomy i granice żartu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ROAST_TECHNIQUES, prepareRoast, roastMe } from "../lib/roast.ts";
import { STUDIO_NOVA_INSTRUCTIONS } from "../lib/chat-instructions.ts";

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

test("instrukcja: roast to wyjątek od uprzejmości, nie przy zwykłej frustracji", () => {
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /Tryb roast \(wyjątek od „uprzejmie”\)/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /Bez roastu, poważnie:\n- frustracja opisuje problem/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /Pierwsza docinka to poziom 1/);
  // Samo zniecierpliwienie i powtórzone pytanie nie włączają roastu (scenariusz testowy, wiadomość 3).
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /zniecierpliwienie bez ataku na nas[^\n]*Serio\? Pytam o prostą rzecz/);
  assert.doesNotMatch(STUDIO_NOVA_INSTRUCTIONS, /powtarza to samo pytanie z rosnącą irytacją/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /przeprosi[^\n]*kończysz roast/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /w polu Szkic najpierw roast/);
});

test("ton: luźny i z humorem także w sprawach firmowych, liczby bez żartów; narzędzia na luzie łączą się z wyceną", () => {
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /Pisz luźno i z humorem — także w sprawach firmowych/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /liczby, ceny, terminy i zasady firmy podawaj zawsze dokładnie/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /Gdy klient ma realny problem[^\n]*\n?[^\n]*najpierw konkret i spokój/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /także w tej samej wiadomości co wycena, termin czy kurs/);
  assert.doesNotMatch(STUDIO_NOVA_INSTRUCTIONS, /nie wtrącaj ich do rozmów o konsultacjach i cenach/);
  // Przykład tonu nie niesie własnych liczb (to byłoby drugie źródło faktów) — kwoty to miejsca na wyniki policzCene.
  assert.match(
    STUDIO_NOVA_INSTRUCTIONS,
    /Przykład 3 \(ton;[^)]*nigdy z tego przykładu\)[\s\S]*\[suma brutto z policzCene\] zł brutto \(\[suma netto\] zł netto \+ \[VAT\] zł VAT 23%\)/,
  );
});

test("praca krok po kroku: prośba o N rzeczy = N wywołań, bez cichego skracania zadania", () => {
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /wykonaj każdą osobnym wywołaniem — nie zastępuj prośby\njedną wspólną wersją/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /zrób tyle, ile się da, i powiedz, ile zdążyłeś/);
});
