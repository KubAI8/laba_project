// Głębia sieci w tle (NEXUS 2100, etap 3): warstwy, paralaksa kursora i podpięcie do rysowania.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import {
  MAX_PARALLAX,
  createNodes,
  depthAlpha,
  depthScale,
  depthSpeed,
  easeLook,
  idleLook,
  NEAR_DEPTH,
  pointerLook,
  project,
  seededRandom,
  stepNodes,
} from "../lib/neural-field.ts";

test("głębia: bliskie węzły większe, jaśniejsze i szybsze od dalekich; środkowa warstwa dryfuje z bazową prędkością", () => {
  assert.ok(depthScale(1) > depthScale(0.5) && depthScale(0.5) > depthScale(0));
  assert.ok(depthAlpha(1) > depthAlpha(0) && depthAlpha(0) > 0 && depthAlpha(1) <= 1, "najdalsze nadal widoczne, najbliższe nie przekracza 1");
  assert.equal(depthSpeed(0.5), 1);
  assert.ok(depthSpeed(1) > depthSpeed(0));
  assert.deepEqual([depthScale(-3), depthScale(9)], [depthScale(0), depthScale(1)], "głębokość jest ograniczona do 0–1");
  const nodes = createNodes(60, 800, 600, seededRandom(7));
  assert.ok(nodes.every((node) => node.z >= 0 && node.z < 1), "każdy węzeł ma głębokość z [0, 1)");
  assert.ok(new Set(nodes.map((node) => node.z.toFixed(2))).size > 10, "węzły są rozłożone na wielu warstwach");
});

test("krok: dalekie węzły dryfują wolniej niż bliskie przy tej samej prędkości początkowej", () => {
  const far = [{ x: 100, y: 100, vx: 20, vy: 0, r: 1, z: 0 }];
  const near = [{ x: 100, y: 100, vx: 20, vy: 0, r: 1, z: 1 }];
  stepNodes(far, 0.05, 1, 500, 400);
  stepNodes(near, 0.05, 1, 500, 400);
  assert.ok(near[0].x - 100 > (far[0].x - 100) * 2.5);
});

test("kursor: spojrzenie -1..1 względem środka okna, zero poza oknem i bez kursora, wygładzane w czasie", () => {
  assert.deepEqual(pointerLook({ x: 400, y: 300 }, 800, 600), { x: 0, y: 0 });
  assert.deepEqual(pointerLook({ x: 800, y: 0 }, 800, 600), { x: 1, y: -1 });
  assert.deepEqual(pointerLook({ x: -9999, y: -9999 }, 800, 600), { x: 0, y: 0 }, "kursor poza stroną");
  assert.deepEqual(pointerLook({ x: 5000, y: 10 }, 800, 600), { x: 0, y: 0 });
  assert.deepEqual(pointerLook({ x: 10, y: 10 }, 0, 0), { x: 0, y: 0 });
  const step = easeLook({ x: 0, y: 0 }, { x: 1, y: -1 }, 0.1);
  assert.ok(step.x > 0 && step.x < 1 && step.y < 0 && step.y > -1, "dąży do celu, ale go nie przeskakuje");
});

test("rzut: paralaksa przeciw spojrzeniu proporcjonalna do głębi (środek nieruchomy), pozycja fizyczna nietknięta", () => {
  const at = (z: number) => ({ x: 200, y: 100, vx: 0, vy: 0, r: 2, z });
  const look = { x: 1, y: 0 };
  assert.equal(project(at(0.5), look).x, 200, "środkowa warstwa stoi w miejscu");
  assert.equal(project(at(1), look).x, 200 - MAX_PARALLAX, "bliska przesuwa się najmocniej, przeciw spojrzeniu");
  assert.equal(project(at(0), look).x, 200 + MAX_PARALLAX, "daleka w przeciwną stronę");
  assert.equal(project(at(1), { x: 0, y: 0 }).x, 200, "bez spojrzenia brak przesunięcia");
  const node = at(1);
  project(node, look);
  assert.equal(node.x, 200);
  assert.equal(project(at(1), look).r, 2 * depthScale(1));
});

test("tło: rysuje rzutowane węzły z jasnością od głębi, spojrzenie kursora tylko w żywym trybie", () => {
  const field = read("app/neural-field.tsx");
  assert.match(field, /view = nodes\.map\(\(n\) => project\(n, look\)\);/);
  assert.match(field, /look = easeLook\(look, onPage \? pointerLook\(pointer, width, height\) : idleLook\(now\), dt\);/, "spojrzenie liczy się w pętli animacji, więc bez ruchu go nie ma");
  assert.match(field, /depthAlpha\(Math\.min\(view\[a\]\.z, view\[b\]\.z\)\)/, "linia blednie z dalszym końcem");
  assert.match(field, /look = \{ x: 0, y: 0 \}; \/\/ bez ruchu/);
  assert.match(field, /synapsePath\(view, from, to\)/, "impulsy biegną po tym, co widać");
});

test("kołysanie bez kursora: małe, ograniczone, zmienne w czasie; pierwszy plan ma poświatę", () => {
  for (const t of [0, 1000, 5000, 20000, 90000]) {
    const look = idleLook(t);
    assert.ok(Math.abs(look.x) <= 0.55 && Math.abs(look.y) <= 0.35, "kołysanie nie przekracza części pełnego spojrzenia");
  }
  assert.notDeepEqual(idleLook(0), idleLook(3000));
  assert.ok(NEAR_DEPTH > 0.5 && NEAR_DEPTH < 1);
  assert.match(read("app/neural-field.tsx"), /if \(n\.z > NEAR_DEPTH\) \{/);
});
