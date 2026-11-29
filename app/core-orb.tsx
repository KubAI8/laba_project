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

const RING_SEGMENTS = 72;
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
    const canvas: HTMLCanvasElement = maybeCanvas;
    const g: CanvasRenderingContext2D = maybeContext;

    const root = document.documentElement;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const prefersLight = window.matchMedia("(prefers-color-scheme: light)");
    const motionOff = () => reduceMotion.matches || root.dataset.motion === "off";

    let side = 0;
    let points = fibonacciSphere(0);
    let rotation = STATIC_ROTATION;
    let spin = CORE_SPIN.idle;
    let ringPhase = 0;
    let time = 0;
    let last = performance.now();
    let frame = 0;
    let tone = parseTone(CORE_TONES.dark.ion);
    let doneAt = -1e9;
    let lastPhase = "";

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
      draw(motionOff() ? "idle" : coreState(root.dataset.agent, root.dataset.phase), performance.now());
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
      g.globalCompositeOperation = light ? "source-over" : "lighter";

      // Miękkie jądro w środku (poświata), mocniejsze tuż po rozbłysku.
      const glow = 0.14 + 0.35 * Math.exp(-Math.max(0, sinceDone) / 450);
      const core = g.createRadialGradient(c, c, 0, c, c, radius * 1.15);
      core.addColorStop(0, `rgba(${color}, ${glow * gain})`);
      core.addColorStop(1, `rgba(${color}, 0)`);
      g.fillStyle = core;
      g.beginPath();
      g.arc(c, c, radius * 1.15, 0, Math.PI * 2);
      g.fill();

      // Cząstki kuli: powłoka oddycha / drży / puszcza fale, a przy myśleniu cząstki układają się w wir.
      for (const p of points) {
        const r = live ? shellRadius(state, time, p.y, sinceDone) : 1;
        const q = rotate({ x: p.x * r, y: p.y * r, z: p.z * r }, rotation + (live ? swirlAngle(state, p.y, time) : 0), TILT);
        const s = perspective(q, radius, c, c);
        const size = (0.7 + 1.5 * s.depth) * (side < 420 ? 0.8 : 1);
        g.fillStyle = `rgba(${color}, ${(0.12 + 0.55 * s.depth) * gain})`;
        g.beginPath();
        g.arc(s.x, s.y, size, 0, Math.PI * 2);
        g.fill();
      }

      // Pierścienie: obracają się w przeciwne strony; przy narzędziu po pierścieniach biegnie jasny impuls.
      g.lineWidth = 1;
      RINGS.forEach((ring, index) => {
        const pts = ringPoints(RING_SEGMENTS, ringPhase * ring.dir + index, ring.tilt);
        const head = (time * 2.4 + index * 2) % (Math.PI * 2);
        for (let i = 0; i < pts.length; i++) {
          const a = perspective(pts[i], radius * ring.scale, c, c);
          const b = perspective(pts[(i + 1) % pts.length], radius * ring.scale, c, c);
          const angle = (i / pts.length) * Math.PI * 2;
          const pulse = state === "tool" && live ? Math.max(0, Math.cos(angle - head)) ** 10 : 0;
          g.strokeStyle = `rgba(${color}, ${(0.07 + 0.2 * a.depth + 0.6 * pulse) * gain})`;
          g.beginPath();
          g.moveTo(a.x, a.y);
          g.lineTo(b.x, b.y);
          g.stroke();
        }
      });
      g.globalCompositeOperation = "source-over";
    }

    function tick(now: number) {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const state = coreState(root.dataset.agent, root.dataset.phase);
      const phase = root.dataset.phase ?? "";
      if (phase === "done" && lastPhase !== "done") doneAt = now;
      lastPhase = phase;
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
