// Tło bez ruchu: zaprojektowany, powtarzalny układ sieci (stały seed) zamiast przypadkowej klatki zatrzymanej animacji.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { createNodes, nodeCount, seededRandom } from "../lib/neural-field.ts";

test("generator z ziarnem: ten sam seed daje ten sam ciąg, wartości w [0, 1), inne ziarna dają inne ciągi", () => {
  const take = (seed: number) => {
    const random = seededRandom(seed);
    return Array.from({ length: 50 }, () => random());
  };
  assert.deepEqual(take(2100), take(2100));
  assert.notDeepEqual(take(2100), take(2101));
  for (const value of take(7)) assert.ok(value >= 0 && value < 1);
  assert.ok(new Set(take(7)).size > 45, "ciąg się nie powtarza i nie utyka");
});

test("układ statyczny: przy tym samym rozmiarze ekranu węzły są identyczne przy każdym wejściu, w granicach ekranu", () => {
  const layout = () => createNodes(nodeCount(1440, 900), 1440, 900, seededRandom(2100));
  assert.deepEqual(layout(), layout());
  for (const node of layout()) assert.ok(node.x >= 0 && node.x <= 1440 && node.y >= 0 && node.y <= 900);
  // Żywy tryb zostaje losowy (bez ziarna układy się różnią), więc różnica jest po stronie trybu, nie przypadku testu.
  assert.notDeepEqual(createNodes(40, 800, 600), createNodes(40, 800, 600));
});

test("sieć: strona wczytana z wyłączonym ruchem ma stały seed i stałą jasność, a przełączanie na żywo zamraża i wznawia bez tworzenia układu od nowa", () => {
  const field = read("app/neural-field.tsx");
  assert.match(field, /const STATIC_SEED = 2100;/);
  assert.match(field, /const STATIC_HEAT = 0\.3;/);
  assert.match(field, /createNodes\(nodeCount\(width, height\), width, height, staticMode \? seededRandom\(STATIC_SEED\) : undefined\)/);
  assert.match(field, /const heat = staticMode \? STATIC_HEAT : Math\.min\(1, Math\.max\(0, \(energy - IDLE_SPEED\) \/ 2\.6\)\);/);
  const applyMode = field.match(/function applyMode\(\) \{([\s\S]*?)\n    \}/)?.[1] ?? "";
  assert.match(applyMode, /staticMode = motionOff\(\);\s*if \(staticMode\) \{\s*pulses = \[\];\s*look = \{ x: 0, y: 0 \};[^\n]*\s*\}\s*start\(\);\s*draw\(\);/);
  // Zamrożenie i wznowienie to zmiana trybu na tych samych węzłach: układu nie tworzymy od nowa (nic nie „skacze”).
  assert.doesNotMatch(applyMode, /resize\(\)|createNodes/);
  assert.match(field, /reduceMotion\.addEventListener\("change", applyMode\);/);
  assert.match(field, /reduceMotion\.removeEventListener\("change", applyMode\);/);
});

test("tło statyczne to „gwiazdy” bez linii: połączenia rysuje tylko żywy tryb (urwane skrawki linii wyglądałyby jak przypadek)", () => {
  const field = read("app/neural-field.tsx");
  assert.match(field, /if \(!staticMode\) \{\s*g\.lineWidth = 1;\s*for \(const \{ a, b, alpha \} of links\(view\)\) \{/);
  // Węzły z poświatą są rysowane zawsze (także w statycznym), więc tło nie jest puste.
  assert.match(field, /for \(const n of view\) \{/);
  assert.match(field, /if \(heat > 0\.15\) \{/, "poświata węzłów przy STATIC_HEAT = 0,3");
});

test("pierścień pola bez ruchu: pełny, nieruchomy obrys w barwie fazy zamiast zatrzymanych łuków", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /html\[data-motion="off"\] \.composer::after \{\s*background: color-mix\(in srgb, var\(--phase-color, var\(--ion\)\) 85%, transparent\);/);
  assert.ok(css.indexOf('html[data-motion="off"] .composer::after') < css.indexOf("@media (prefers-reduced-motion: no-preference)"));
});
