"use client";

import { useEffect, useRef } from "react";
import {
  IDLE_SPEED,
  LINK_DISTANCE,
  POINTER_DISTANCE,
  SYNAPSE_EVENT,
  SYNAPSE_MS,
  agentState,
  createNodes,
  easeEnergy,
  linkAlpha,
  links,
  nodeCount,
  pointAlong,
  speedFor,
  stepNodes,
  synapsePath,
  type Node,
  type Point,
  type SynapseTone,
} from "../lib/neural-field";

type Pulse = { from: Point; to: Point; path: number[]; tone: SynapseTone; start: number };

// Kolory impulsów (RGB) — te same co jon / plazma / słońce w nexus.css.
const TONES: Record<"dark" | "light", Record<SynapseTone, string>> = {
  dark: { ion: "94, 242, 255", plasma: "184, 107, 255", solar: "255, 211, 107" },
  light: { ion: "47, 75, 255", plasma: "212, 0, 155", solar: "255, 122, 0" },
};

// Środek elementu na ekranie albo zapasowy punkt, gdy go nie ma (np. wąski ekran bez prawej kolumny).
function anchor(selector: string, fallback: Point): Point {
  const rect = document.querySelector(selector)?.getBoundingClientRect();
  return rect && rect.width > 0 ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : fallback;
}

// Żywe tło „NEXUS 2100”: sieć neuronowa pod całą aplikacją. Spokojnie dryfuje, a gdy agent pracuje (czat ustawia
// data-agent="working" na <html>), rozpędza się i rozświetla. Kursor „łączy się” z najbliższymi węzłami.
// Bez ruchu przy prefers-reduced-motion (jedna statyczna klatka), pauza w ukrytej karcie, gęstość pikseli ≤ 2.
export default function NeuralField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const root = document.documentElement;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const prefersLight = window.matchMedia("(prefers-color-scheme: light)");
    const pointer = { x: -9999, y: -9999 };
    let width = 0;
    let height = 0;
    let nodes: Node[] = [];
    let energy = IDLE_SPEED;
    let last = performance.now();
    let frame = 0;
    let pulses: Pulse[] = [];

    function palette() {
      const theme = root.dataset.theme;
      const light = theme === "light" || (theme !== "dark" && prefersLight.matches);
      // [kolor linii, kolor węzłów, siła] — jasny motyw dostaje elektryczny błękit i magentę (te same co jon i plazma w nexus.css).
      return light
        ? { line: "47, 75, 255", node: "212, 0, 155", gain: 0.85, tones: TONES.light }
        : { line: "94, 242, 255", node: "184, 107, 255", gain: 1, tones: TONES.dark };
    }

    // Impuls narzędzia: od pola wpisywania, przez najbliższe węzły, do kolumny kroków (albo prawej krawędzi ekranu).
    function fire(event: Event) {
      if (reduceMotion.matches || document.hidden || nodes.length === 0) return;
      const tone = (event as CustomEvent<{ tone?: SynapseTone }>).detail?.tone ?? "ion";
      const from = anchor(".composer", { x: width / 2, y: height - 60 });
      const to = anchor(".side-right", { x: width - 40, y: height * 0.35 });
      pulses = [...pulses.slice(-5), { from, to, path: synapsePath(nodes, from, to), tone, start: performance.now() }];
    }

    // Świetlny ślad do miejsca, gdzie jest głowa impulsu, i jasna głowa; po dotarciu ślad gaśnie przez 40% czasu przelotu.
    function drawPulses(now: number, tones: Record<SynapseTone, string>) {
      pulses = pulses.filter((pulse) => now - pulse.start < SYNAPSE_MS * 1.4);
      for (const pulse of pulses) {
        const t = (now - pulse.start) / SYNAPSE_MS;
        const fade = t <= 1 ? 1 : 1 - (t - 1) / 0.4;
        const points = [pulse.from, ...pulse.path.map((i) => nodes[i]).filter(Boolean), pulse.to];
        const color = tones[pulse.tone];
        const steps = 24;
        ctx!.lineWidth = 2;
        ctx!.strokeStyle = `rgba(${color}, ${0.75 * fade})`;
        ctx!.shadowColor = `rgba(${color}, ${fade})`;
        ctx!.shadowBlur = 12;
        ctx!.beginPath();
        for (let s = 0; s <= steps; s++) {
          const p = pointAlong(points, (Math.min(t, 1) * s) / steps);
          if (s === 0) ctx!.moveTo(p.x, p.y);
          else ctx!.lineTo(p.x, p.y);
        }
        ctx!.stroke();
        if (t <= 1) {
          const head = pointAlong(points, t);
          ctx!.fillStyle = `rgba(${color}, 1)`;
          ctx!.beginPath();
          ctx!.arc(head.x, head.y, 4, 0, Math.PI * 2);
          ctx!.fill();
        }
        ctx!.shadowBlur = 0;
      }
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas!.width = Math.round(width * dpr);
      canvas!.height = Math.round(height * dpr);
      canvas!.style.width = `${width}px`;
      canvas!.style.height = `${height}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      nodes = createNodes(nodeCount(width, height), width, height);
      draw();
    }

    function draw() {
      const { line, node, gain, tones } = palette();
      // 0 przy spokoju, 1 przy pełnej pracy agenta — steruje jasnością i „oddechem” sieci.
      const heat = Math.min(1, Math.max(0, (energy - IDLE_SPEED) / 2.6));
      ctx!.clearRect(0, 0, width, height);

      ctx!.lineWidth = 1;
      for (const { a, b, alpha } of links(nodes)) {
        ctx!.strokeStyle = `rgba(${line}, ${alpha * (0.2 + 0.4 * heat) * gain})`;
        ctx!.beginPath();
        ctx!.moveTo(nodes[a].x, nodes[a].y);
        ctx!.lineTo(nodes[b].x, nodes[b].y);
        ctx!.stroke();
      }

      for (const n of nodes) {
        const distance = Math.hypot(n.x - pointer.x, n.y - pointer.y);
        const near = linkAlpha(distance, POINTER_DISTANCE);
        if (near > 0) {
          ctx!.strokeStyle = `rgba(${node}, ${near * 0.55 * gain})`;
          ctx!.beginPath();
          ctx!.moveTo(pointer.x, pointer.y);
          ctx!.lineTo(n.x, n.y);
          ctx!.stroke();
        }
        const radius = n.r * (1 + 0.5 * heat + near);
        ctx!.fillStyle = `rgba(${node}, ${(0.45 + 0.4 * heat + near * 0.3) * gain})`;
        ctx!.beginPath();
        ctx!.arc(n.x, n.y, radius, 0, Math.PI * 2);
        ctx!.fill();
        if (heat > 0.15) {
          ctx!.fillStyle = `rgba(${line}, ${0.08 * heat * gain})`;
          ctx!.beginPath();
          ctx!.arc(n.x, n.y, radius * 4, 0, Math.PI * 2);
          ctx!.fill();
        }
      }
      if (pulses.length > 0) drawPulses(performance.now(), tones);
    }

    function tick(now: number) {
      const dt = (now - last) / 1000;
      last = now;
      energy = easeEnergy(energy, speedFor(agentState(root.dataset.agent)), dt);
      stepNodes(nodes, dt, energy, width, height);
      draw();
      frame = requestAnimationFrame(tick);
    }

    function start() {
      cancelAnimationFrame(frame);
      if (reduceMotion.matches || document.hidden) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }

    const onPointerMove = (event: PointerEvent) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    };
    const onPointerLeave = () => {
      pointer.x = pointer.y = -9999;
    };

    resize();
    start();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerleave", onPointerLeave);
    document.addEventListener("visibilitychange", start);
    reduceMotion.addEventListener("change", start);
    window.addEventListener(SYNAPSE_EVENT, fire);

    return () => {
      window.removeEventListener(SYNAPSE_EVENT, fire);
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", start);
      reduceMotion.removeEventListener("change", start);
    };
  }, []);

  return <canvas ref={canvasRef} className="neural-field" aria-hidden="true" />;
}
