"use client";

import { useEffect, useRef } from "react";
import {
  CORE_SPIN,
  CORE_STATE_TONE,
  CORE_TONES,
  RINGS,
  RING_SPEED,
  coreState,
  fibonacciSphere,
  lerpTone,
  parseTone,
  particleCount,
  perspective,
  ringPoints,
  rotate,
  shellRadius,
  swirlAngle,
  toneCss,
  type CoreState,
} from "../lib/core-particles";
import { easeEnergy } from "../lib/neural-field";

const RING_SEGMENTS = 48;
const DEPTH_LAYERS = 4; // warstwy głębi cząstek: tyle wypełnień na klatkę zamiast jednego na cząstkę
const FRAME_MS = 33; // ~30 klatek/s: ruch jest powolny, a tło nie powinno obciążać karty graficznej bardziej niż treść
const TILT = 0.35; // stałe pochylenie kuli, żeby biegun nie patrzył prosto w oko
const STATIC_ROTATION = 0.7; // bez ruchu: powtarzalny, spokojny układ

// Rdzeń: kula z cząstek i pierścieni za całą aplikacją (lib/core-particles.ts). Stan bierze z data-agent / data-phase na <html>.
// Leży pod siecią w tle (wcześniej w DOM), nie łapie myszy i jest przyćmiony, żeby panele z treścią były czytelne. Bez ruchu
// (system albo przełącznik „Ruch”) rysuje jedną statyczną klatkę; pauza w ukrytej karcie; gęstość pikseli ≤ 2.
export default function CoreOrb() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const maybeCanvas = canvasRef.current;
    const maybeContext = maybeCanvas?.getContext("2d");
    if (!maybeCanvas || !maybeContext) return;
    // Strona powitalna (app/landing) ma własne, granatowe tło: tam nie rysujemy i nie zużywamy baterii.
    if (document.querySelector("[data-landing]")) return;
    const canvas: HTMLCanvasElement = maybeCanvas;
    const g: CanvasRenderingContext2D = maybeContext;

    const root = document.documentElement;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const prefersLight = window.matchMedia("(prefers-color-scheme: light)");
    const motionOff = () => reduceMotion.matches || root.dataset.motion === "off";

    let side = 0;
    let points = fibonacciSphere(0);
    let xs = new Float32Array(0); // zrzutowane pozycje cząstek (bufory używane ponownie, bez alokacji na klatkę)
    let ys = new Float32Array(0);
    let depths = new Float32Array(0);
    let rotation = STATIC_ROTATION;
    let spin = CORE_SPIN.idle;
    let ringPhase = 0;
    let time = 0;
    let last = performance.now();
    let frame = 0;
    let tone = parseTone(CORE_TONES.dark.ion);
    let doneAt = -1e9;
    let lastState: CoreState = "idle";

    const isLight = () => root.dataset.theme === "light" || (root.dataset.theme !== "dark" && prefersLight.matches);

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      side = Math.round(Math.min(window.innerWidth, window.innerHeight) * 0.78);
      side = Math.min(side, 720);
      canvas.width = Math.round(side * dpr);
      canvas.height = Math.round(side * dpr);
      canvas.style.width = `${side}px`;
      canvas.style.height = `${side}px`;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      points = fibonacciSphere(particleCount(side));
      xs = new Float32Array(points.length);
      ys = new Float32Array(points.length);
      depths = new Float32Array(points.length);
      draw(motionOff() ? "idle" : coreState(root.dataset.agent, root.dataset.phase, root.dataset.access), performance.now());
    }

    function draw(state: CoreState, now: number) {
      const light = isLight();
      const target = parseTone((light ? CORE_TONES.light : CORE_TONES.dark)[CORE_STATE_TONE[state]]);
      tone = motionOff() ? target : lerpTone(tone, target, 0.06);
      const color = toneCss(tone);
      const gain = light ? 0.8 : 1;
      const radius = side * 0.28;
      const c = side / 2;
      const sinceDone = now - doneAt;
      const live = !motionOff();

      g.clearRect(0, 0, side, side);

      // Miękkie jądro w środku (poświata), mocniejsze tuż po rozbłysku.
      const glow = 0.14 + 0.35 * Math.exp(-Math.max(0, sinceDone) / 450);
      const core = g.createRadialGradient(c, c, 0, c, c, radius * 1.15);
      core.addColorStop(0, `rgba(${color}, ${glow * gain})`);
      core.addColorStop(1, `rgba(${color}, 0)`);
      g.fillStyle = core;
      g.beginPath();
      g.arc(c, c, radius * 1.15, 0, Math.PI * 2);
      g.fill();

      // Cząstki kuli: powłoka oddycha / drży / puszcza fale, a przy myśleniu cząstki układają się w wir. Rzutujemy raz, a rysujemy
      // wsadowo: cząstki w kilku warstwach głębi, każda warstwa jednym wypełnieniem (zamiast osobnego kółka na cząstkę).
      const count = points.length;
      for (let i = 0; i < count; i++) {
        const p = points[i];
        const r = live ? shellRadius(state, time, p.y, sinceDone) : 1;
        const q = rotate({ x: p.x * r, y: p.y * r, z: p.z * r }, rotation + (live ? swirlAngle(state, p.y, time) : 0), TILT);
        const s = perspective(q, radius, c, c);
        xs[i] = s.x;
        ys[i] = s.y;
        depths[i] = s.depth;
      }
      const dot = side < 420 ? 1.6 : 2.2;
      for (let layer = 0; layer < DEPTH_LAYERS; layer++) {
        const near = (layer + 0.5) / DEPTH_LAYERS;
        const size = dot * (0.45 + 0.9 * near);
        g.fillStyle = `rgba(${color}, ${(0.12 + 0.55 * near) * gain})`;
        g.beginPath();
        for (let i = 0; i < count; i++) {
          if (Math.min(DEPTH_LAYERS - 1, Math.floor(depths[i] * DEPTH_LAYERS)) === layer) g.rect(xs[i] - size / 2, ys[i] - size / 2, size, size);
        }
        g.fill();
      }

      // Pierścienie: obracają się w przeciwne strony. Każdy to dwie kreski (przednia i tylna połowa, różna jasność), a przy narzędziu
      // po pierścieniach biegnie jasny impuls rysowany osobno tylko tam, gdzie jest widoczny.
      g.lineWidth = 1;
      RINGS.forEach((ring, index) => {
        const pts = ringPoints(RING_SEGMENTS, ringPhase * ring.dir + index, ring.tilt).map((p) => perspective(p, radius * ring.scale, c, c));
        const head = (time * 2.4 + index * 2) % (Math.PI * 2);
        const back = new Path2D();
        const front = new Path2D();
        const pulse = new Path2D();
        let pulsing = false;
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          const target = a.depth + b.depth > 1 ? front : back;
          target.moveTo(a.x, a.y);
          target.lineTo(b.x, b.y);
          if (state === "tool" && live && Math.cos((i / pts.length) * Math.PI * 2 - head) > 0.85) {
            pulse.moveTo(a.x, a.y);
            pulse.lineTo(b.x, b.y);
            pulsing = true;
          }
        }
        g.strokeStyle = `rgba(${color}, ${0.08 * gain})`;
        g.stroke(back);
        g.strokeStyle = `rgba(${color}, ${0.24 * gain})`;
        g.stroke(front);
        if (pulsing) {
          g.lineWidth = 2;
          g.strokeStyle = `rgba(${color}, ${0.8 * gain})`;
          g.stroke(pulse);
          g.lineWidth = 1;
        }
      });
      g.globalCompositeOperation = "source-over";
    }

    function tick(now: number) {
      frame = requestAnimationFrame(tick);
      if (now - last < FRAME_MS) return; // ograniczenie do ~30 klatek/s (czas sumuje się do następnej rysowanej klatki)
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const state = coreState(root.dataset.agent, root.dataset.phase, root.dataset.access);
      // Chwila zdarzenia (rozbłysk po pracy albo po dobrym haśle, drżenie po złym): zapisujemy przy wejściu w stan.
      if (state !== lastState && (state === "done" || state === "granted" || state === "denied")) doneAt = now;
      lastState = state;
      time += dt;
      spin = easeEnergy(spin, CORE_SPIN[state], dt);
      rotation += spin * dt;
      ringPhase += 0.25 * RING_SPEED[state] * dt;
      draw(state, now);
    }

    function start() {
      cancelAnimationFrame(frame);
      if (motionOff() || document.hidden) {
        draw("idle", performance.now());
        return;
      }
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }

    const attributes = new MutationObserver(start);
    attributes.observe(root, { attributes: true, attributeFilter: ["data-motion", "data-theme"] });
    resize();
    start();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", start);
    reduceMotion.addEventListener("change", start);

    return () => {
      attributes.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", start);
      reduceMotion.removeEventListener("change", start);
    };
  }, []);

  return <canvas ref={canvasRef} className="core-orb" aria-hidden="true" />;
}
