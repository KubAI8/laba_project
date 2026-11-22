// Żywe tło „NEXUS 2100”: logika sieci (bez canvas) i podpięcie do aplikacji.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  IDLE_SPEED,
  LINK_DISTANCE,
  MAX_NODES,
  MIN_NODES,
  WORKING_SPEED,
  agentState,
  createNodes,
  easeEnergy,
  linkAlpha,
  links,
  nodeCount,
  speedFor,
  stepNodes,
} from "../lib/neural-field.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// Deterministyczny „losowy” generator, żeby testy się nie rozjeżdżały.
function seeded(seed: number) {
  let value = seed;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}

test("stan agenta: tylko „working” rozpędza sieć, wszystko inne (brak atrybutu, śmieci) to spokój", () => {
  assert.equal(agentState("working"), "working");
  assert.equal(agentState("idle"), "idle");
  assert.equal(agentState(undefined), "idle");
  assert.equal(agentState("<script>"), "idle");
  assert.equal(speedFor("idle"), IDLE_SPEED);
  assert.equal(speedFor("working"), WORKING_SPEED);
  assert.ok(WORKING_SPEED > IDLE_SPEED * 2, "praca agenta jest wyraźnie widoczna w tempie sieci");
});

test("liczba węzłów rośnie z powierzchnią, ale ma dolną i górną granicę", () => {
  assert.equal(nodeCount(320, 480), MIN_NODES, "telefon nie zostaje pusty");
  assert.equal(nodeCount(7680, 4320), MAX_NODES, "ogromny ekran nie zwalnia");
  const hd = nodeCount(1280, 800);
  assert.ok(hd > MIN_NODES && hd < MAX_NODES, `1280×800 → ${hd}`);
  assert.ok(nodeCount(1920, 1080) >= nodeCount(1280, 800));
});

test("węzły powstają w oknie, z prędkością w sensownym zakresie i różnymi rozmiarami", () => {
  const nodes = createNodes(60, 800, 600, seeded(7));
  assert.equal(nodes.length, 60);
  for (const node of nodes) {
    assert.ok(node.x >= 0 && node.x <= 800 && node.y >= 0 && node.y <= 600);
    const speed = Math.hypot(node.vx, node.vy);
    assert.ok(speed >= 6 - 1e-9 && speed <= 20 + 1e-9, `prędkość ${speed}`);
    assert.ok(node.r >= 0.8 && node.r <= 2.4);
  }
  assert.ok(new Set(nodes.map((node) => node.r.toFixed(2))).size > 10, "węzły mają różne rozmiary");
});

test("krok: węzły się poruszają, szybciej przy pracy agenta, i odbijają od krawędzi, nie wychodząc poza okno", () => {
  const start = createNodes(40, 500, 400, seeded(3));
  const calm = start.map((node) => ({ ...node }));
  const busy = start.map((node) => ({ ...node }));
  stepNodes(calm, 0.016, IDLE_SPEED, 500, 400);
  stepNodes(busy, 0.016, WORKING_SPEED, 500, 400);
  const travelled = (nodes: typeof calm) => nodes.reduce((sum, node, i) => sum + Math.hypot(node.x - start[i].x, node.y - start[i].y), 0);
  assert.ok(travelled(busy) > travelled(calm) * 3, "w trybie pracy sieć przesuwa się wyraźnie dalej");

  const bounce = [{ x: 1, y: 399, vx: -50, vy: 50, r: 1 }];
  for (let i = 0; i < 20; i++) stepNodes(bounce, 0.05, 1, 500, 400);
  assert.ok(bounce[0].x >= 0 && bounce[0].x <= 500 && bounce[0].y >= 0 && bounce[0].y <= 400, "pozostaje w oknie");
  assert.ok(bounce[0].vx > 0 && bounce[0].vy < 0, "kierunki odwrócone po odbiciu");
});

test("krok: długa przerwa (karta w tle) nie powoduje skoku — dt obcięte do 50 ms", () => {
  const node = [{ x: 100, y: 100, vx: 20, vy: 0, r: 1 }];
  stepNodes(node, 30, 1, 500, 400);
  assert.ok(Math.abs(node[0].x - 101) < 1e-9, `przesunięcie ${node[0].x - 100}`);
});

test("linie: pełna przy zetknięciu, zero poza zasięgiem, kwadratowe wygaszanie, tylko pary w zasięgu", () => {
  assert.equal(linkAlpha(0), 1);
  assert.equal(linkAlpha(LINK_DISTANCE), 0);
  assert.equal(linkAlpha(LINK_DISTANCE * 2), 0);
  assert.equal(linkAlpha(LINK_DISTANCE / 2), 0.25);
  assert.equal(linkAlpha(Number.NaN), 0);
  const pair = links([
    { x: 0, y: 0, vx: 0, vy: 0, r: 1 },
    { x: 30, y: 40, vx: 0, vy: 0, r: 1 }, // odległość 50
    { x: 900, y: 900, vx: 0, vy: 0, r: 1 },
  ]);
  assert.equal(pair.length, 1);
  assert.deepEqual([pair[0].a, pair[0].b], [0, 1]);
  assert.ok(Math.abs(pair[0].alpha - (1 - 50 / LINK_DISTANCE) ** 2) < 1e-9);
});

test("energia płynnie dąży do celu, nie skacze i nie przestrzeliwuje", () => {
  let energy = IDLE_SPEED;
  for (let i = 0; i < 20; i++) energy = easeEnergy(energy, WORKING_SPEED, 0.016);
  assert.ok(energy > IDLE_SPEED && energy < WORKING_SPEED);
  assert.equal(easeEnergy(1, 3.6, 10), 3.6, "duże dt dochodzi dokładnie do celu");
  assert.equal(easeEnergy(2, 2, 0.1), 2);
  assert.equal(easeEnergy(1, 3, -5), 1, "ujemne dt nic nie zmienia");
});

test("tło jest podpięte: komponent w layoucie przed treścią, canvas ukryty dla czytników, ruch wyłączany przy prefers-reduced-motion, pauza w tle", () => {
  const layout = read("app/layout.tsx");
  assert.match(layout, /import NeuralField from "\.\/neural-field";/);
  assert.ok(layout.indexOf("<NeuralField />") > 0 && layout.indexOf("<NeuralField />") < layout.indexOf("{children}"), "tło przed treścią");
  const field = read("app/neural-field.tsx");
  assert.match(field, /aria-hidden="true"/);
  assert.match(field, /matchMedia\("\(prefers-reduced-motion: reduce\)"\)/);
  assert.match(field, /visibilitychange/);
  assert.match(field, /cancelAnimationFrame/);
  assert.match(field, /Math\.min\(window\.devicePixelRatio \|\| 1, 2\)/, "gęstość pikseli ograniczona do 2");
  assert.match(field, /agentState\(root\.dataset\.agent\)/);
});

test("czat ustawia data-agent na <html> zależnie od pracy agenta i znacznik data-live przy odpowiedzi, która właśnie powstaje", () => {
  const chat = read("app/chat.tsx");
  assert.match(chat, /root\.dataset\.agent = working \? "working" : "idle";/);
  assert.match(chat, /delete root\.dataset\.agent;/, "sprzątanie po odmontowaniu czatu");
  assert.match(chat, /data-live=\{message\.id === lastAssistant\?\.id && isAgentWorking \? "true" : undefined\}/);
});
