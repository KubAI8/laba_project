// Synapsy narzędzi: impuls przez sieć od pola wpisywania do kolumny kroków, w kolorze narzędzia.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SYNAPSE_EVENT, pointAlong, synapsePath, toolTone } from "../lib/neural-field.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("kolor impulsu: pieniądze = słońce, twórcze = plazma, wiedza i reszta = jon", () => {
  assert.equal(toolTone("policzCene"), "solar");
  assert.equal(toolTone("zacheta"), "solar");
  assert.equal(toolTone("generujObraz"), "plasma");
  assert.equal(toolTone("searchKnowledge"), "ion");
  assert.equal(toolTone("nieznane"), "ion");
});

test("ścieżka: start przy źródle, każdy skok w zasięgu połączenia i bliżej celu", () => {
  const nodes = [0, 100, 200, 300, 400].map((x) => ({ x, y: 0 }));
  const path = synapsePath(nodes, { x: -10, y: 0 }, { x: 520, y: 0 }, 150);
  assert.deepEqual(path, [0, 1, 2, 3, 4]);
  assert.deepEqual(synapsePath([], { x: 0, y: 0 }, { x: 1, y: 1 }), []);
  // Brak sąsiada w zasięgu = ścieżka kończy się na starcie (impuls leci prosto do celu).
  assert.deepEqual(synapsePath([{ x: 0, y: 0 }, { x: 900, y: 0 }], { x: 0, y: 0 }, { x: 1000, y: 0 }, 150), [0]);
});

test("punkt na łamanej: początek, środek długości i koniec", () => {
  const points = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
  assert.deepEqual(pointAlong(points, 0), { x: 0, y: 0 });
  assert.deepEqual(pointAlong(points, 0.5), { x: 100, y: 0 });
  assert.deepEqual(pointAlong(points, 1), { x: 100, y: 100 });
  assert.deepEqual(pointAlong([{ x: 5, y: 5 }], 0.3), { x: 5, y: 5 });
});

test("podpięcie: czat wysyła zdarzenie tylko dla nowych wywołań w trakcie pracy, sieć je odbiera i sprząta", () => {
  assert.equal(SYNAPSE_EVENT, "nexus:synapse");
  const chat = read("app/chat.tsx");
  assert.match(chat, /const firstRun = seenToolCallsRef\.current === null;/, "historia przy wczytaniu nie strzela");
  assert.match(chat, /if \(working && !firstRun\) \{\s*window\.dispatchEvent\(new CustomEvent\(SYNAPSE_EVENT/);
  const field = read("app/neural-field.tsx");
  assert.match(field, /window\.addEventListener\(SYNAPSE_EVENT, fire\);/);
  assert.match(field, /window\.removeEventListener\(SYNAPSE_EVENT, fire\);/);
  assert.match(field, /if \(reduceMotion\.matches \|\| document\.hidden \|\| nodes\.length === 0\) return;/, "bez ruchu przy reduced motion");
});
