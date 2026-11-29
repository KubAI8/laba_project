// Zegar misji w pigułce nagłówka: format czasu, treść pigułki w każdej fazie i zachowanie komponentu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { formatClock, formatRunStats, formatSeconds } from "../lib/run-stats.ts";
import { pillLabel } from "../lib/agent-phase.ts";

test("zegar mm:ss: sekundy zaokrąglane w dół, minuty, ujemne i skrajne wartości", () => {
  assert.deepEqual([0, 999, 1000, 7200, 59_999, 60_000, 83_000, -5000].map(formatClock), ["00:00", "00:00", "00:01", "00:07", "00:59", "01:00", "01:23", "00:00"]);
  assert.equal(formatClock(100 * 60_000 + 5000), "99:05", "minuty obcięte do 99");
});

test("czas zadania: jedna cyfra po przecinku i jednostka, tak samo jak w statystyce pod odpowiedzią", () => {
  assert.equal(formatSeconds(7200), "7,2 s");
  assert.equal(formatSeconds(23_400), "23,4 s");
  assert.equal(formatSeconds(0), "0 s");
  assert.equal(formatRunStats(4, 9, 23_400), "4 kroki · 9 wywołań narzędzi · 23,4 s", "refaktoryzacja nie zmieniła istniejącej statystyki");
});

test("pigułka: w trakcie pracy zegar i numer kroku (bez numeru, gdy żaden krok z narzędziem jeszcze nie ruszył), po końcu czas zadania", () => {
  assert.equal(pillLabel({ phase: "thinking", elapsedMs: 3000, steps: 0 }), "◉ 00:03");
  assert.equal(pillLabel({ phase: "tool", elapsedMs: 7400, steps: 2 }), "◉ 00:07 · KROK 2");
  assert.equal(pillLabel({ phase: "thinking", elapsedMs: 65_000, steps: 3 }), "◉ 01:05 · KROK 3");
  assert.equal(pillLabel({ phase: "done", elapsedMs: 9000, steps: 2, durationMs: 7200 }), "✓ 7,2 s");
  assert.equal(pillLabel({ phase: "done", elapsedMs: 9000, steps: 2 }), "✓ Gotowe", "bez czasu z serwera");
});

test("komponent: zegar liczy od montowania przez wszystkie fazy, tyka tylko w trakcie pracy, a timer jest sprzątany", () => {
  const pill = read("app/phase-pill.tsx");
  assert.match(pill, /const startedAt = useRef\(Date\.now\(\)\);/);
  assert.match(pill, /const running = phase !== "done";/);
  assert.match(pill, /if \(!running\) return;\s*setNow\(Date\.now\(\)\);\s*const timer = setInterval\(\(\) => setNow\(Date\.now\(\)\), 1000\);\s*return \(\) => clearInterval\(timer\);\s*\}, \[running\]\);/);
});

test("styl pigułki: bez wersalików (jednostka „s”) i z cyframi o stałej szerokości, żeby zegar nie drżał", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const pill = css.match(/\.phase-pill \{([^}]*)\}/)?.[1] ?? "";
  assert.match(pill, /text-transform: none;/);
  assert.match(pill, /font-variant-numeric: tabular-nums;/);
});
