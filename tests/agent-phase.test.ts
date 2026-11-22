// Barwa interfejsu zależna od fazy pracy agenta (data-phase): logika fazy, podpięcie w czacie i reguły CSS.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DONE_GLOW_MS, hasRunningTool, phaseFor } from "../lib/agent-phase.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const part = (value: object) => value as never;

test("faza: bez pracy brak fazy, przy pracy „myśli”, a gdy narzędzie w toku „narzędzie”", () => {
  assert.equal(phaseFor(false, false), undefined);
  assert.equal(phaseFor(false, true), undefined, "narzędzie bez pracy agenta nie ustawia fazy");
  assert.equal(phaseFor(true, false), "thinking");
  assert.equal(phaseFor(true, true), "tool");
});

test("narzędzie w toku: wejście się układa albo czeka na wynik; wynik i błąd to koniec; zwykły tekst to nie narzędzie", () => {
  assert.equal(hasRunningTool([part({ type: "text", text: "Cześć" })]), false);
  assert.equal(hasRunningTool([part({ type: "tool-policzCene", toolCallId: "1", state: "input-streaming" })]), true);
  assert.equal(hasRunningTool([part({ type: "tool-policzCene", toolCallId: "1", state: "input-available", input: {} })]), true);
  assert.equal(hasRunningTool([part({ type: "tool-policzCene", toolCallId: "1", state: "output-available", input: {}, output: {} })]), false);
  assert.equal(hasRunningTool([part({ type: "tool-policzCene", toolCallId: "1", state: "output-error", input: {}, errorText: "x" })]), false);
  // Jedno zakończone i jedno w toku = nadal „narzędzie”.
  assert.equal(
    hasRunningTool([
      part({ type: "tool-czas", toolCallId: "1", state: "output-available", input: {}, output: {} }),
      part({ type: "tool-waluty", toolCallId: "2", state: "input-available", input: {} }),
    ]),
    true,
  );
  assert.equal(hasRunningTool([]), false);
});

test("błysk po zakończeniu trwa krótko (do 5 s), żeby nie wyglądał na stan stały", () => {
  assert.ok(DONE_GLOW_MS >= 1000 && DONE_GLOW_MS <= 5000);
});

test("czat: faza ustawiana na <html>, błysk „done” po końcu pracy ze sprzątaniem timera i atrybutu przy odmontowaniu", () => {
  const chat = read("app/chat.tsx");
  assert.match(chat, /const toolRunning = working && lastAssistant \? hasRunningTool\(lastAssistant\.parts\) : false;/);
  assert.match(chat, /root\.dataset\.phase = phase;/);
  assert.match(chat, /root\.dataset\.phase = "done";\s*const timer = setTimeout\(\(\) => delete root\.dataset\.phase, DONE_GLOW_MS\);\s*return \(\) => clearTimeout\(timer\);/);
  assert.match(chat, /useEffect\(\(\) => \(\) => void delete document\.documentElement\.dataset\.phase, \[\]\);/);
  // Stary atrybut data-agent (sieć w tle, pierścień) działa dalej niezależnie od fazy.
  assert.match(chat, /root\.dataset\.agent = working \? "working" : "idle";/);
});

test("CSS: poświata fazy to zarejestrowany kolor (płynne przenikanie), warstwa tła body i trzy barwy; przejścia tylko bez prefers-reduced-motion", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /@property --phase-glow \{\s*syntax: "<color>";\s*inherits: true;\s*initial-value: transparent;/);
  assert.match(css, /radial-gradient\(1000px 520px at 50% -12%, var\(--phase-glow\), transparent 65%\),/);
  for (const [phase, glow] of [["thinking", "thinking"], ["tool", "tool"], ["done", "done"]]) {
    assert.match(css, new RegExp(`html\\[data-phase="${phase}"\\] \\{\\s*--phase-glow: var\\(--glow-${glow}\\);`));
  }
  assert.match(css, /html\[data-phase="thinking"\] \.composer::before \{\s*background: color-mix\(in srgb, var\(--plasma\) 55%, transparent\);/);
  assert.match(css, /html\[data-phase="tool"\] \.composer::before \{\s*background: color-mix\(in srgb, var\(--solar\) 60%, transparent\);/);
  // Widoczny wskaźnik: pigułka ze stanem w nagłówku (po jednej treści na fazę) i obwiednia nagłówka w barwie fazy.
  assert.match(css, /html\[data-phase\] \.header > div:first-child::after \{[^}]*border: 1px solid var\(--phase-color\);[^}]*color: var\(--text\);/);
  for (const [phase, text] of [["thinking", "Agent myśli"], ["tool", "Używa narzędzia"], ["done", "Gotowe"]]) {
    assert.match(css, new RegExp(`html\\[data-phase="${phase}"\\] \\.header > div:first-child::after \\{\\s*content: "${text}";`));
  }
  assert.match(css, /html\[data-phase="tool"\] \{\s*--phase-color: var\(--solar\);/);
  assert.match(css, /html\[data-phase\] \.header \{\s*border-color: color-mix\(in srgb, var\(--phase-color\) 75%, transparent\);/);
  const motion = css.slice(css.indexOf("@media (prefers-reduced-motion: no-preference)"));
  assert.match(motion, /\.header \{\s*transition: border-color 0\.6s ease, box-shadow 0\.6s ease;/);
  assert.match(motion, /html \{\s*transition: --phase-glow 1\.2s ease;/);
  assert.match(motion, /\.composer::before \{\s*transition: background-color 1s ease;/);
  const outsideMotion = css.slice(0, css.indexOf("@media (prefers-reduced-motion: no-preference)"));
  assert.ok(!/--phase-glow \d/.test(outsideMotion), "poza blokiem ruchu brak przejść poświaty");
});
