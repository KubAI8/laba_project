// Potok importu: stany węzłów z prawdziwych etapów, podpięcie w formularzu bazy wiedzy i style.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { NODE_GLYPHS, NODE_STATE_TEXT, PIPELINE_LABELS, PIPELINE_STAGES, pipelineStates } from "../lib/import-pipeline.ts";

test("etapy potoku to dokładnie etapy importu z serwera, w kolejności: podział, embeddingi, zapis", () => {
  assert.deepEqual(PIPELINE_STAGES, ["split", "embed", "save"]);
  assert.deepEqual(PIPELINE_STAGES.map((stage) => PIPELINE_LABELS[stage]), ["Podział", "Embeddingi", "Zapis"]);
  const knowledge = read("lib/knowledge.ts");
  assert.match(knowledge, /export const IMPORT_STAGES = \["split", "embed", "save"\] as const;\s*export type ImportStage = \(typeof IMPORT_STAGES\)\[number\];/, "typ etapu wynika z listy, więc potok nie rozjedzie się z serwerem");
});

test("poza importem wszystkie węzły czekają (potok jako schemat)", () => {
  assert.deepEqual(pipelineStates({ stage: null, finished: false }), ["pending", "pending", "pending"]);
});

test("w trakcie importu: wcześniejsze etapy gotowe, bieżący trwa, późniejsze czekają", () => {
  assert.deepEqual(pipelineStates({ stage: "split", finished: false }), ["active", "pending", "pending"]);
  assert.deepEqual(pipelineStates({ stage: "embed", finished: false }), ["done", "active", "pending"]);
  assert.deepEqual(pipelineStates({ stage: "save", finished: false }), ["done", "done", "active"]);
});

test("błąd na etapie: wcześniejsze gotowe, ten z błędem, późniejsze czekają (także gdy strumień jeszcze wskazuje etap)", () => {
  assert.deepEqual(pipelineStates({ stage: null, failedAt: "split", finished: false }), ["failed", "pending", "pending"]);
  assert.deepEqual(pipelineStates({ stage: null, failedAt: "embed", finished: false }), ["done", "failed", "pending"]);
  assert.deepEqual(pipelineStates({ stage: null, failedAt: "save", finished: false }), ["done", "done", "failed"]);
  assert.deepEqual(pipelineStates({ stage: "embed", failedAt: "save", finished: false }), ["done", "done", "failed"], "błąd ma pierwszeństwo");
});

test("sukces: wszystkie gotowe i ma pierwszeństwo przed resztą", () => {
  assert.deepEqual(pipelineStates({ stage: null, finished: true }), ["done", "done", "done"]);
  assert.deepEqual(pipelineStates({ stage: "save", failedAt: "embed", finished: true }), ["done", "done", "done"]);
});

test("znaki i opisy każdego stanu: znak niesie stan obok koloru, czytnik ekranu dostaje słowo", () => {
  assert.deepEqual(NODE_GLYPHS, { pending: "○", active: "◉", done: "✓", failed: "△" });
  assert.deepEqual(NODE_STATE_TEXT, { pending: "oczekuje", active: "trwa", done: "gotowe", failed: "błąd" });
  assert.equal(new Set(Object.values(NODE_GLYPHS)).size, 4, "każdy stan ma inny znak");
});

test("formularz: potok z prawdziwych stanów (etap, błąd, zapisano) tuż nad komunikatem o postępie; komunikat role=\"status\" zostaje", () => {
  const form = read("app/upload/upload-form.tsx");
  assert.match(form, /<ImportPipeline states=\{pipelineStates\(\{ stage, failedAt: problem\?\.stage, finished: saved !== null \}\)\} \/>\s*\{stage && \(\s*<p className="upload-progress" role="status">/);
  const component = read("app/import-pipeline.tsx");
  assert.match(component, /<ol className="pipeline" aria-label="Etapy importu">/);
  assert.match(component, /<li key=\{stage\} className="pipeline-step" data-state=\{states\[index\]\}>/);
  assert.match(component, /<span className="sr-only">\s*\{PIPELINE_LABELS\[stage\]\}: \{NODE_STATE_TEXT\[states\[index\]\]\}/);
  assert.match(component, /<span className="pipeline-node" aria-hidden="true">/);
});

test("style: linia łącząca zapalona od osiągniętego etapu, stan na obrysie, znak i podpis z tokenów, pulsowanie tylko w bloku ruchu", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\.pipeline-step \+ \.pipeline-step::before \{[^}]*left: -50%;[^}]*width: 100%;/);
  assert.match(css, /\.pipeline-step\[data-state="done"\]::before,\s*\.pipeline-step\[data-state="active"\]::before,\s*\.pipeline-step\[data-state="failed"\]::before \{\s*background: var\(--ion\);/);
  assert.match(css, /\.pipeline-node \{[^}]*color: var\(--text\);[^}]*border: 2px solid/);
  assert.match(css, /\.pipeline-step\[data-state="active"\] \.pipeline-node \{\s*border-color: var\(--solar\);/);
  assert.match(css, /\.pipeline-step\[data-state="failed"\] \.pipeline-node \{\s*border-color: var\(--danger\);/);
  assert.match(css, /\.pipeline-label \{[^}]*color: var\(--muted\);/);
  const motionAt = css.indexOf("@media (prefers-reduced-motion: no-preference)");
  assert.match(css.slice(motionAt), /\.pipeline-step\[data-state="active"\] \.pipeline-node \{\s*animation: node-pulse 1s ease-in-out infinite;/);
  assert.ok(!/\.pipeline[^{]*\{[^}]*animation/.test(css.slice(0, motionAt)), "poza blokiem ruchu brak animacji potoku");
});
