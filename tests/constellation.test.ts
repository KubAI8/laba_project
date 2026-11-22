// Źródła jako konstelacja: układ węzłów, grubość linii, siła sygnału i podpięcie w liście źródeł.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SIGNAL_BARS, constellationLayout, linkWidth, signalBars } from "../lib/constellation.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("siła sygnału: próg 50% = 1 kreska, co 10 punktów kolejna, od 90% pełny zasięg, wartości skrajne obcięte", () => {
  assert.deepEqual([50, 59, 60, 70, 80, 89, 90, 100].map(signalBars), [1, 1, 2, 3, 4, 4, 5, 5]);
  assert.equal(signalBars(0), 1);
  assert.equal(signalBars(150), SIGNAL_BARS);
});

test("grubość linii: 1 px przy progu, 4 px przy 100%, rośnie liniowo i nie wychodzi poza zakres", () => {
  assert.equal(linkWidth(50), 1);
  assert.equal(linkWidth(75), 2.5);
  assert.equal(linkWidth(100), 4);
  assert.equal(linkWidth(10), 1);
  assert.equal(linkWidth(300), 4);
});

test("układ: węzły równo na elipsie, pierwszy u góry, przy dwóch po bokach, wszystkie w granicach planszy", () => {
  assert.deepEqual(constellationLayout(0, 240, 120), []);
  assert.deepEqual(constellationLayout(1, 240, 120), [{ x: 120, y: 18 }]);
  assert.deepEqual(constellationLayout(2, 240, 120), [{ x: 18, y: 60 }, { x: 222, y: 60 }]);
  assert.deepEqual(constellationLayout(4, 240, 120), [
    { x: 120, y: 18 },
    { x: 222, y: 60 },
    { x: 120, y: 102 },
    { x: 18, y: 60 },
  ]);
  for (const count of [3, 5, 8]) {
    const nodes = constellationLayout(count, 240, 120);
    assert.equal(nodes.length, count);
    assert.equal(new Set(nodes.map(({ x, y }) => `${x},${y}`)).size, count, "węzły się nie nakładają");
    for (const { x, y } of nodes) assert.ok(x >= 18 && x <= 222 && y >= 18 && y <= 102, `w granicach: ${x},${y}`);
  }
});

test("lista źródeł: konstelacja nad listą, numer węzła = numer na liście, kreski siły sygnału, tekst „podobieństwo X%” i „Pokaż fragment” zostają", () => {
  const list = read("app/knowledge-sources.tsx");
  assert.match(list, /<Constellation sources=\{sources\} \/>/);
  assert.match(list, /<span className="kb-index" aria-hidden="true">\{index \+ 1\}<\/span>/);
  assert.match(list, /<SignalBars procent=\{source\.procent\} \/>/);
  assert.match(list, /podobieństwo \{source\.procent\}%/);
  assert.match(list, /Pokaż fragment/);
  const svg = read("app/constellation.tsx");
  assert.match(svg, /role="img" aria-label=\{description\}/, "wykres ma tekstowy opis dla czytników");
  assert.match(svg, /strokeWidth=\{linkWidth\(sources\[i\]\.procent\)\} pathLength=\{1\}/);
  assert.match(svg, /<SignalBars|export function SignalBars/);
  assert.match(svg, /aria-label=\{`Siła sygnału \$\{lit\} z \$\{SIGNAL_BARS\}`\}/);
});

test("style: linie rysują się tylko bez prefers-reduced-motion, a bez ruchu są od razu pełne; kolory z palety NEXUS", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const motionAt = css.indexOf("@media (prefers-reduced-motion: no-preference)");
  assert.match(css.slice(motionAt), /\.kb-link \{\s*stroke-dasharray: 1;\s*animation: kb-draw 0\.9s ease-out both;/);
  assert.ok(!/stroke-dasharray/.test(css.slice(0, motionAt)), "bez ruchu brak kreskowania (linie pełne)");
  assert.match(css, /\.kb-link \{\s*stroke: var\(--ion\);/);
  assert.match(css, /\.kb-core \{\s*fill: var\(--solar\);/);
  assert.match(css, /\.kb-node circle \{\s*fill: var\(--surface-strong\);\s*stroke: var\(--plasma\);/);
  assert.match(css, /\.kb-node text \{[^}]*fill: var\(--text\);/, "numer w węźle w kolorze tekstu (kontrast)");
  assert.match(css, /\.kb-signal i\.on \{\s*background: var\(--ion\);/);
  // Wykres tylko na dużym ekranie i tylko w prawej kolumnie; wszędzie indziej (czat, mały ekran) sama lista z paskami.
  assert.match(css, /\.kb-constellation \{\s*display: none;/, "domyślnie ukryty");
  assert.match(css, /@media \(min-width: 1180px\) \{\s*\.side \.kb-constellation \{\s*display: block;/);
  assert.ok(!/\.msg \.kb-constellation/.test(css), "żadnych wyjątków dla czatu — domyślnie ukryty");
  assert.match(read("app/answer-panel.tsx"), /<KnowledgeSources sources=\{knowledgeSources\} \/>/, "kolumna po prawej renderuje źródła razem z konstelacją");
});
