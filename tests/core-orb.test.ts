// Rdzeń: kula w tle za aplikacją z czterema stanami (spoczynek, myślenie, narzędzie, gotowe), sterowana atrybutami na <html>.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";

const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
const motionAt = css.indexOf("@media (prefers-reduced-motion: no-preference)");

test("komponent: czysta dekoracja (aria-hidden), serwerowa, bez stanu; leży w DOM przed siecią, więc pod nią", () => {
  const orb = read("app/core-orb.tsx");
  assert.match(orb, /<div className="core" aria-hidden="true">/);
  for (const part of ["core-halo", "core-body", "core-ring", "core-ping"]) assert.match(orb, new RegExp(`className="${part}"`));
  assert.doesNotMatch(orb, /"use client"|useState|useEffect/);
  const layout = read("app/layout.tsx");
  assert.match(layout, /import CoreOrb from "\.\/core-orb";/);
  assert.match(layout, /<CoreOrb \/>\s*<NeuralField \/>/);
});

test("kula: stały, wyśrodkowany układ za treścią, bez przechwytywania myszy, kolor z fazy pracy (jon bez fazy)", () => {
  const block = (selector: string) => css.match(new RegExp(`${selector.replace(/[.[\]>*]/g, "\\$&")} \\{([^}]*)\\}`))?.[1] ?? "";
  const core = block(".core");
  assert.match(core, /--core-color: var\(--phase-color, var\(--ion\)\);/);
  assert.match(core, /position: fixed;/);
  assert.match(core, /z-index: -1;/);
  assert.match(core, /pointer-events: none;/);
  assert.match(block(".core-body"), /opacity: 0\.42;/, "przyćmiona, żeby nie dominowała nad treścią");
  assert.match(css, /:root\[data-theme="light"\] \.core-body \{\s*opacity: 0\.3;/);
});

test("animacje rdzenia: wszystkie w bloku ruchu — oddech zawsze, obrót przy myśleniu, fala przy narzędziu, rozbłysk po zakończeniu", () => {
  const motion = css.slice(motionAt);
  assert.match(motion, /\.core-body \{\s*animation: core-breathe var\(--core-beat, 9s\) ease-in-out infinite;/);
  assert.match(motion, /html\[data-agent="working"\] \.core \{\s*--core-beat: 2\.6s;/, "szybszy oddech podczas pracy");
  assert.match(motion, /html\[data-phase="thinking"\] \.core-ring \{\s*animation: core-spin 7s linear infinite;/);
  assert.match(motion, /html\[data-phase="tool"\] \.core-ping \{\s*animation: core-ping 1\.3s ease-out infinite;/);
  assert.match(motion, /html\[data-phase="done"\] \.core-halo \{\s*animation: core-flash 1\.4s ease-out 1;/, "rozbłysk jednorazowy");
  assert.ok(!/\.core[^{]*\{[^}]*animation/.test(css.slice(0, motionAt)), "poza blokiem ruchu rdzeń się nie porusza");
  for (const name of ["core-breathe", "core-spin", "core-ping", "core-flash"]) assert.match(css, new RegExp(`@keyframes ${name} \\{`));
});
