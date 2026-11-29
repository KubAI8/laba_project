// Graf myślenia w prawej kolumnie: układ z prawdziwych kroków, stany, skracanie, podpięcie i style.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { GRAPH_WIDTH, MAX_BRANCH, MAX_ROWS, ROW_HEIGHT, TOP_PAD, edgePath, graphSummary, nodeCaption, thoughtGraph, type GraphStepInput } from "../lib/thought-graph.ts";

const tool = (name: string, count = 1) => ({ name, label: name, count });

test("układ: pytanie na górze, kroki w wierszach, odpowiedź na dole; wszystko wyśrodkowane w kolumnie", () => {
  const graph = thoughtGraph([[tool("baza")], [tool("policzCene")]], [false, false], false);
  assert.deepEqual(graph.nodes.map((node) => node.id), ["question", "s0-0", "s1-0", "answer"]);
  assert.deepEqual(graph.nodes.map((node) => node.y), [TOP_PAD, TOP_PAD + ROW_HEIGHT, TOP_PAD + 2 * ROW_HEIGHT, TOP_PAD + 3 * ROW_HEIGHT]);
  assert.ok(graph.nodes.every((node) => node.x === GRAPH_WIDTH / 2), "jedno narzędzie w kroku leży na środku");
  assert.equal(graph.height, TOP_PAD + 3 * ROW_HEIGHT + TOP_PAD);
  assert.equal(graph.hidden, 0);
});

test("gałęzie: kilka narzędzi w jednym kroku leży obok siebie, każde połączone z poprzednim wierszem i z następnym", () => {
  const graph = thoughtGraph([[tool("a"), tool("b")], [tool("c")]], [false, false], false);
  const row = graph.nodes.filter((node) => node.y === TOP_PAD + ROW_HEIGHT);
  assert.deepEqual(row.map((node) => node.x), [GRAPH_WIDTH / 3, (2 * GRAPH_WIDTH) / 3]);
  assert.deepEqual(graph.edges.map((edge) => edge.id), ["question>s0-0", "question>s0-1", "s0-0>s1-0", "s0-1>s1-0", "s1-0>answer"]);
  assert.ok(graph.edges.every((edge) => edge.d.startsWith("M ") && edge.d.includes(" C ")));
});

test("nadmiar gałęzi: ponad limit zlewa się w ostatni węzeł z sumą wywołań, wiersz się mieści", () => {
  const many: GraphStepInput = [tool("a", 2), tool("b"), tool("c", 3), tool("d", 4)];
  const graph = thoughtGraph([many], [false], false);
  const row = graph.nodes.filter((node) => node.kind === "tool");
  assert.equal(row.length, MAX_BRANCH);
  assert.deepEqual([row.at(-1)!.label, row.at(-1)!.count], ["+2", 7]);
  assert.ok(row.every((node) => node.x > 0 && node.x < GRAPH_WIDTH));
});

test("długi łańcuch: pokazuje ostatnie kroki, reszta w liczniku; numeracja węzłów zostaje prawdziwa", () => {
  const steps = Array.from({ length: MAX_ROWS + 3 }, (_, i) => [tool(`t${i}`)]);
  const graph = thoughtGraph(steps, steps.map(() => false), false);
  assert.equal(graph.hidden, 3);
  assert.equal(graph.nodes.filter((node) => node.kind === "tool").length, MAX_ROWS);
  assert.equal(graph.nodes[1].id, "s3-0", "pierwszy widoczny to czwarty krok");
});

test("stany: krok w toku pulsuje, ukończony jest pełny, odpowiedź czeka dopóki agent pracuje", () => {
  const working = thoughtGraph([[tool("a")], [tool("b")]], [false, true], true);
  assert.deepEqual(working.nodes.map((node) => node.state), ["done", "done", "running", "pending"]);
  assert.deepEqual(working.edges.map((edge) => edge.state), ["done", "running", "pending"]);
  const finished = thoughtGraph([[tool("a")]], [false], false);
  assert.equal(finished.nodes.at(-1)!.state, "done");
  const noInfo = thoughtGraph([[tool("a")]], [], false);
  assert.equal(noInfo.nodes[1].state, "done", "brak informacji o kroku = ukończony");
});

test("barwa i kształt: węzły kolorowane rodzajem narzędzia (jak impulsy sieci), pytanie i odpowiedź w jonie", () => {
  const graph = thoughtGraph([[tool("policzCene"), tool("generujObraz"), tool("baza")]], [false], false);
  assert.deepEqual(graph.nodes.map((node) => node.tone), ["ion", "solar", "plasma", "ion", "ion"]);
});

test("krzywa i podpisy: pionowe styczne, skracanie z kropką, licznik tylko dla powtórzonych narzędzi", () => {
  assert.equal(edgePath(10, 0, 50, 40), "M 10 0 C 10 20, 50 20, 50 40");
  assert.equal(nodeCaption({ label: "Pogoda", count: 1, kind: "tool" }), "Pogoda");
  assert.equal(nodeCaption({ label: "Pogoda", count: 6, kind: "tool" }), "Pogoda ×6");
  assert.equal(nodeCaption({ label: "Kalkulator złożony", count: 1, kind: "tool" }), "Kalkulator…");
  assert.equal(nodeCaption({ label: "Odpowiedź", count: 3, kind: "answer" }), "Odpowiedź", "licznik tylko dla narzędzi");
});

test("opis dla czytników: poprawna liczba mnoga, bez grafu mówi o braku kroków, wspomina o odpowiedzi w toku", () => {
  assert.equal(graphSummary([], false), "Brak kroków z narzędziami.");
  assert.equal(graphSummary([[tool("a")]], false), "Przebieg odpowiedzi: 1 krok, 1 wywołanie narzędzi.");
  assert.equal(graphSummary([[tool("a", 2)], [tool("b")]], true), "Przebieg odpowiedzi: 2 kroki, 3 wywołania narzędzi, odpowiedź w toku.");
  assert.match(graphSummary([[tool("a", 5)]], false), /5 wywołań/);
});

test("podpięcie: kolumna rysuje graf nad listą kroków (lista zostaje jako tekst), dane z prawdziwych kroków ostatniej odpowiedzi", () => {
  const panel = read("app/answer-panel.tsx");
  assert.match(panel, /<ThoughtGraphView\s+graph=\{thoughtGraph\(graphSteps, stepInfos\.map\(\(info\) => info\.running\), answering\)\}/);
  assert.ok(panel.indexOf("<ThoughtGraphView") < panel.indexOf('<ol className="panel-steps">'), "graf nad listą");
  const chat = read("app/chat.tsx");
  assert.match(chat, /graphSteps=\{panelGraphSteps\}\s*answering=\{working\}/);
  assert.match(chat, /toolSteps\(lastAssistant\)\.map\(\(tools\) => tools\.map\(\(\{ name, count \}\) => \(\{ name, label: toolDisplayName\(name\), count \}\)\)\)/);
  const view = read("app/thought-graph.tsx");
  assert.match(view, /role="img" aria-label=\{graphSummary\(steps, answering\)\}/);
  assert.doesNotMatch(view, /"use client"/, "graf nie potrzebuje stanu");
});

test("style: stan z kształtem (pełny, pulsujący, przerywany), podpisy z tokenów, animacje tylko w bloku ruchu", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\.tg-node\[data-state="pending"\] circle \{[^}]*fill: transparent;[^}]*stroke-dasharray: 3 3;/);
  assert.match(css, /\.tg-node text \{[^}]*fill: var\(--muted\);/);
  assert.match(css, /\.tg-edge\[data-state="running"\] \{\s*stroke: var\(--solar\);\s*stroke-dasharray: 4 4;/);
  const motionAt = css.indexOf("@media (prefers-reduced-motion: no-preference)");
  const motion = css.slice(motionAt);
  assert.match(motion, /\.tg-node\[data-state="running"\] circle \{\s*animation: tg-pulse 1s ease-in-out infinite;/);
  assert.match(motion, /\.tg-edge\[data-state="running"\] \{\s*animation: tg-flow 0\.8s linear infinite;/);
  assert.ok(!/\.tg-[^{]*\{[^}]*animation/.test(css.slice(0, motionAt)), "poza blokiem ruchu graf stoi w miejscu");
});
