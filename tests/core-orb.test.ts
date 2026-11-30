// Rdzeń: kula z cząstek i pierścieni za aplikacją, cztery stany z atrybutów na <html>.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import {
  CORE_SPIN,
  CORE_STATE_TONE,
  CORE_TONES,
  RINGS,
  RING_SPEED,
  coreState,
  fibonacciSphere,
  flashRadius,
  lerpTone,
  parseTone,
  particleCount,
  perspective,
  ringPoints,
  rotate,
  shellRadius,
  swirlAngle,
  toneCss,
} from "../lib/core-particles.ts";

test("stan: faza ma pierwszeństwo, bez fazy decyduje data-agent (pracuje = myślenie), reszta to spoczynek", () => {
  assert.equal(coreState("idle", "thinking"), "thinking");
  assert.equal(coreState("working", "tool"), "tool");
  assert.equal(coreState("idle", "done"), "done");
  assert.equal(coreState("working", undefined), "thinking");
  assert.equal(coreState(undefined, undefined), "idle");
  assert.equal(coreState("working", "nieznana"), "thinking", "śmieciowa faza nie psuje stanu");
  assert.deepEqual(CORE_STATE_TONE, { idle: "ion", thinking: "plasma", tool: "solar", done: "ion", scanning: "ion", granted: "ion", denied: "danger" });
});

test("kolory: te same co jon / plazma / słońce w nexus.css i w sieci w tle; przejście barw i zapis rgba", () => {
  const css = read("app/nexus.css");
  const field = read("app/neural-field.tsx");
  for (const [theme, tones] of Object.entries(CORE_TONES)) {
    assert.ok(field.includes(`${theme}: { ion: "${tones.ion}", plasma: "${tones.plasma}", solar: "${tones.solar}" }`.replace(/, danger.*$/, "")), `${theme}: zgodne z siecią w tle`);
  }
  assert.ok(css.includes("--ion: #5ef2ff;") && CORE_TONES.dark.ion === "94, 242, 255");
  assert.deepEqual(parseTone("94, 242, 255"), [94, 242, 255]);
  assert.deepEqual(lerpTone([0, 0, 0], [100, 200, 50], 0.5), [50, 100, 25]);
  assert.deepEqual(lerpTone([0, 0, 0], [10, 10, 10], 9), [10, 10, 10], "k ograniczone do 0–1");
  assert.equal(toneCss([93.6, 242.2, 255]), "94, 242, 255");
});

test("kula: punkty równomiernie na sferze jednostkowej, deterministyczne, od bieguna do bieguna", () => {
  const points = fibonacciSphere(200);
  assert.equal(points.length, 200);
  for (const p of points) assert.ok(Math.abs(Math.hypot(p.x, p.y, p.z) - 1) < 1e-9);
  assert.equal(points[0].y, 1);
  assert.equal(points.at(-1)!.y, -1);
  assert.deepEqual(fibonacciSphere(200), points);
  assert.deepEqual(fibonacciSphere(1), [{ x: 1, y: 0, z: 0 }]);
  assert.ok(Math.abs(points.reduce((sum, p) => sum + p.x, 0)) < 5, "bez skupisk po jednej stronie");
});

test("obrót i rzut: obrót zachowuje długość, bliższe punkty są dalej od środka i mają większą głębię", () => {
  const p = { x: 0.6, y: 0.3, z: 0.74 };
  const turned = rotate(p, 1.1, 0.4);
  assert.ok(Math.abs(Math.hypot(turned.x, turned.y, turned.z) - Math.hypot(p.x, p.y, p.z)) < 1e-9);
  assert.deepEqual(rotate(p, 0, 0), p);
  const near = perspective({ x: 1, y: 0, z: 1 }, 100, 200, 200);
  const far = perspective({ x: 1, y: 0, z: -1 }, 100, 200, 200);
  assert.ok(near.x > far.x && near.depth === 1 && far.depth === 0);
  assert.deepEqual(perspective({ x: 0, y: 0, z: 0 }, 100, 200, 200), { x: 200, y: 200, depth: 0.5 });
});

test("ruch: oddech w spoczynku, wir przy myśleniu, fala przy narzędziu, rozbłysk po zakończeniu opada do zera", () => {
  const idle = [0, 1, 2, 3].map((t) => shellRadius("idle", t, 0, 1e9));
  assert.ok(idle.every((r) => r > 0.96 && r < 1.04), "oddech jest delikatny");
  assert.ok(new Set(idle.map((r) => r.toFixed(3))).size > 1, "i zmienia się w czasie");
  assert.equal(swirlAngle("idle", 0.8, 1), 0);
  assert.notEqual(swirlAngle("thinking", 0.8, 1), 0);
  assert.notEqual(swirlAngle("thinking", 0.8, 1), swirlAngle("thinking", -0.8, 1), "różne szerokości skręcają się różnie");
  const wave = [0, 0.2, 0.4, 0.6].map((t) => shellRadius("tool", t, 0.3, 1e9));
  assert.ok(Math.max(...wave) > 1.05 && Math.min(...wave) >= 1, "fala tylko wypycha powłokę na zewnątrz");
  assert.ok(flashRadius(0) > 0.4 && flashRadius(0) > flashRadius(450) && flashRadius(5000) < 0.001);
  assert.equal(flashRadius(-100), 0, "przed rozbłyskiem nic");
  assert.ok(shellRadius("done", 0, 0, 0) > 1.4, "tuż po zakończeniu kula jest wyraźnie rozszerzona");
});

test("tempo: myślenie obraca kulę i pierścienie szybciej niż spoczynek; pierścienie kręcą się w różne strony i pod różnymi kątami", () => {
  assert.ok(CORE_SPIN.thinking > CORE_SPIN.idle * 3);
  assert.ok(RING_SPEED.thinking > RING_SPEED.idle * 2);
  assert.ok(RINGS.some((ring) => ring.dir < 0) && RINGS.some((ring) => ring.dir > 0));
  assert.equal(new Set(RINGS.map((ring) => ring.tilt)).size, RINGS.length);
  assert.ok(RINGS.every((ring, i) => i === 0 || ring.scale > RINGS[i - 1].scale), "pierścienie rosną od kuli na zewnątrz");
  const ring = ringPoints(72, 0.5, 0.4);
  assert.equal(ring.length, 72);
  for (const p of ring) assert.ok(Math.abs(Math.hypot(p.x, p.y, p.z) - 1) < 1e-9, "punkty leżą na okręgu jednostkowym");
});

test("gęstość: mniej cząstek na małym ekranie", () => {
  assert.ok(particleCount(300) < particleCount(500) && particleCount(500) < particleCount(720));
});

test("komponent: canvas za aplikacją (aria-hidden), przed siecią w DOM, pętla tylko z ruchem, pauza w ukrytej karcie, sprzątanie", () => {
  const orb = read("app/core-orb.tsx");
  assert.match(orb, /<canvas ref=\{canvasRef\} className="core-orb" aria-hidden="true" \/>/);
  assert.match(orb, /Math\.min\(window\.devicePixelRatio \|\| 1, 2\)/);
  assert.match(orb, /if \(motionOff\(\) \|\| document\.hidden\) \{\s*draw\("idle", performance\.now\(\)\);\s*return;/, "bez ruchu jedna statyczna klatka");
  assert.match(orb, /if \(state !== lastState && \(state === "done"/, "chwila zdarzenia raz, przy wejściu w stan");
  assert.match(orb, /state === "tool" && live && Math\.cos\(\(i \/ pts\.length\) \* Math\.PI \* 2 - head\) > 0\.85/, "impuls po pierścieniach przy narzędziu");
  assert.match(orb, /cancelAnimationFrame\(frame\);\s*window\.removeEventListener\("resize", resize\);/);
  const layout = read("app/layout.tsx");
  assert.match(layout, /<CoreOrb \/>\s*<NeuralField \/>/);
});

test("style: canvas przyklejony za treścią, bez myszy i bez animacji w CSS (ruch rysuje skrypt)", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const block = css.match(/\.core-orb \{([^}]*)\}/)?.[1] ?? "";
  assert.match(block, /position: fixed;/);
  assert.match(block, /z-index: -1;/);
  assert.match(block, /pointer-events: none;/);
  assert.ok(!/core/.test(css.slice(css.indexOf("@media (prefers-reduced-motion: no-preference)"))), "żadnych reguł rdzenia w bloku animacji");
});

test("logowanie: skanowanie, dobre hasło i złe hasło (także blokada) mają własne stany i mają pierwszeństwo przed fazą pracy", () => {
  assert.equal(coreState(undefined, undefined, "scanning"), "scanning");
  assert.equal(coreState(undefined, undefined, "granted"), "granted");
  assert.equal(coreState(undefined, undefined, "denied"), "denied");
  assert.equal(coreState(undefined, undefined, "locked"), "denied", "blokada po zbyt wielu próbach wygląda jak odrzucenie");
  assert.equal(coreState("working", "tool", "denied"), "denied");
  for (const ignored of ["idle", "unavailable", "failed", "", null, undefined]) assert.equal(coreState(undefined, "done", ignored), "done", `${ignored} nie zmienia stanu`);
  assert.equal(CORE_STATE_TONE.denied, "danger");
  assert.equal(CORE_TONES.dark.danger, "255, 92, 122");
  assert.equal(CORE_TONES.light.danger, "192, 18, 47");
});

test("złe hasło: kula się kurczy i drży, potem uspokaja; nie ma rozbłysku; dobre hasło rozbłyska; skanowanie wiruje szybko", () => {
  const start = shellRadius("denied", 0.01, 0.3, 0);
  assert.ok(start < 0.97 + 0.05, "tuż po odrzuceniu kula jest zmniejszona");
  const later = [0, 0.1, 0.2, 0.3].map((t) => shellRadius("denied", t, 0.3, 6000));
  assert.ok(later.every((r) => Math.abs(r - 1) < 0.01), "po kilku sekundach drżenie ustaje");
  assert.ok(shellRadius("granted", 0, 0, 0) > 1.4, "dobre hasło: rozbłysk jak po zakończeniu pracy");
  assert.ok(CORE_SPIN.scanning > CORE_SPIN.thinking && RING_SPEED.scanning > RING_SPEED.thinking);
  assert.ok(CORE_SPIN.denied < CORE_SPIN.idle && RING_SPEED.denied < RING_SPEED.idle, "po odrzuceniu pierścienie niemal stają");
});

test("podpięcie: ekran logowania ustawia data-access na <html> (i sprząta), kula czyta go razem z fazą i zapisuje chwilę zdarzenia", () => {
  const login = read("app/login/login-form.tsx");
  assert.match(login, /if \(access === "idle"\) delete root\.dataset\.access;\s*else root\.dataset\.access = access;/);
  assert.match(login, /return \(\) => \{\s*delete root\.dataset\.access;\s*\};\s*\}, \[access\]\);/);
  const orb = read("app/core-orb.tsx");
  assert.match(orb, /coreState\(root\.dataset\.agent, root\.dataset\.phase, root\.dataset\.access\)/);
  assert.match(orb, /state === "done" \|\| state === "granted" \|\| state === "denied"/);
});

test("wydajność: wsadowe rysowanie cząstek (kilka wypełnień, nie jedno na cząstkę), ~30 klatek/s, bufory wielokrotnego użytku, bez rozmycia za panelami", () => {
  const orb = read("app/core-orb.tsx");
  assert.match(orb, /const FRAME_MS = 33;/);
  assert.match(orb, /if \(now - last < FRAME_MS\) return;/);
  assert.match(orb, /for \(let layer = 0; layer < DEPTH_LAYERS; layer\+\+\)/);
  assert.match(orb, /new Float32Array\(points\.length\)/);
  assert.doesNotMatch(orb, /arc\(s\.x/, "żadnych osobnych kółek na cząstkę");
  assert.doesNotMatch(orb, /"lighter"/);
  const css = read("app/nexus.css");
  assert.match(css, /\.panel \{[^}]*backdrop-filter: none;/);
});
