"use client";

import { useEffect, useRef } from "react";
import {
  IDLE_SPEED,
  POINTER_DISTANCE,
  SYNAPSE_EVENT,
  SYNAPSE_MS,
  agentState,
  createNodes,
  NEAR_DEPTH,
  depthAlpha,
  easeEnergy,
  easeLook,
  idleLook,
  linkAlpha,
  links,
  nodeCount,
  pointAlong,
  pointerLook,
  project,
  seededRandom,
  speedFor,
  stepNodes,
  synapsePath,
  type Look,
  type Node,
  type Point,
  type Projected,
  type SynapseTone,
} from "../lib/neural-field";

type Pulse = { from: Point; to: Point; path: number[]; tone: SynapseTone; start: number };

// Kolory (RGB) — te same co jon / plazma / słońce w nexus.css (pilnuje tego test w tests/nexus-2100.test.ts).
// Linie sieci mają kolor jonu, węzły kolor plazmy, impulsy kolor narzędzia.
const TONES: Record<"dark" | "light", Record<SynapseTone, string>> = {
  dark: { ion: "94, 242, 255", plasma: "184, 107, 255", solar: "255, 211, 107" },
  light: { ion: "47, 75, 255", plasma: "212, 0, 155", solar: "255, 122, 0" },
};

// W spokoju (bez pracy agenta i impulsów) węzły dryfują o ułamek piksela na klatkę, więc rysujemy co ok. 33 ms (30 klatek/s).
const CALM_FRAME_S = 0.03;

// Tło bez ruchu (przełącznik „Ruch” albo system): same kropki ze stałą, spokojną jasnością, narysowane raz. Wyłączenie w trakcie
// pracy zamraża sieć w miejscu; gdy strona jest wczytana od razu z wyłączonym ruchem, nie ma czego zamrażać, więc układ jest
// powtarzalny (stały seed), a nie przypadkowy.
const STATIC_SEED = 2100;
const STATIC_HEAT = 0.3;

// Środek elementu na ekranie albo zapasowy punkt, gdy go nie ma (np. wąski ekran bez prawej kolumny).
function anchor(selector: string, fallback: Point): Point {
  const rect = document.querySelector(selector)?.getBoundingClientRect();
  return rect && rect.width > 0 ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : fallback;
}

// Żywe tło „NEXUS 2100”: sieć neuronowa pod całą aplikacją, ułożona w głębi (bliskie węzły większe i jaśniejsze, dalekie drobne i
// blade, a kursor przesuwa warstwy z paralaksą). Spokojnie dryfuje, a gdy agent pracuje (czat ustawia
// data-agent="working" na <html>), rozpędza się i rozświetla. Kursor „łączy się” z najbliższymi węzłami.
// Bez ruchu przy prefers-reduced-motion (jedna statyczna klatka), pauza w ukrytej karcie, gęstość pikseli ≤ 2.
export default function NeuralField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const maybeCanvas = canvasRef.current;
    const maybeContext = maybeCanvas?.getContext("2d");
    if (!maybeCanvas || !maybeContext) return;
    // Strona powitalna (app/landing) ma własne, granatowe tło: tam nie rysujemy i nie zużywamy baterii.
    if (document.querySelector("[data-landing]")) return;
    // Jawnie niepuste: zawężenie typu z powyższego warunku nie sięga do funkcji zadeklarowanych niżej.
    const canvas: HTMLCanvasElement = maybeCanvas;
    const g: CanvasRenderingContext2D = maybeContext;

    const root = document.documentElement;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const prefersLight = window.matchMedia("(prefers-color-scheme: light)");
    // Bez ruchu (system albo przełącznik „Ruch” w ustawieniach): jedna statyczna klatka, bez pętli i bez impulsów.
    const motionOff = () => reduceMotion.matches || root.dataset.motion === "off";
    // Bez ruchu: same kropki (bez linii) i stała jasność. Zmienia się razem z przełącznikiem; układ węzłów tworzy tylko resize().
    let staticMode = motionOff();
    const pointer = { x: -9999, y: -9999 };
    let width = 0;
    let height = 0;
    let nodes: Node[] = [];
    // Węzły rzutowane na ekran (głębia + paralaksa kursora): rysujemy je, a nie pozycje fizyczne.
    let view: Projected[] = [];
    let look: Look = { x: 0, y: 0 };
    let energy = IDLE_SPEED;
    let last = performance.now();
    let frame = 0;
    let pulses: Pulse[] = [];

    function palette() {
      const theme = root.dataset.theme;
      const light = theme === "light" || (theme !== "dark" && prefersLight.matches);
      const tones = light ? TONES.light : TONES.dark;
      // Jasny motyw ma elektryczny błękit i magentę, a sieć jest tam odrobinę mniej przezroczysta niż mocny kolor sugeruje (gain).
      return { tones, line: tones.ion, node: tones.plasma, gain: light ? 0.85 : 1 };
    }

    // Impuls narzędzia: od pola wpisywania, przez najbliższe węzły, do kolumny kroków (albo prawej krawędzi ekranu).
    function fire(event: Event) {
      if (motionOff() || document.hidden || nodes.length === 0) return;
      const tone = (event as CustomEvent<{ tone?: SynapseTone }>).detail?.tone ?? "ion";
      const from = anchor(".composer", { x: width / 2, y: height - 60 });
      const to = anchor(".side-right", { x: width - 40, y: height * 0.35 });
      pulses = [...pulses.slice(-5), { from, to, path: synapsePath(view, from, to), tone, start: performance.now() }];
    }

    // Świetlny ślad do miejsca, gdzie jest głowa impulsu, i jasna głowa; po dotarciu ślad gaśnie przez 40% czasu przelotu.
    function drawPulses(now: number, tones: Record<SynapseTone, string>) {
      pulses = pulses.filter((pulse) => now - pulse.start < SYNAPSE_MS * 1.4);
      for (const pulse of pulses) {
        const t = (now - pulse.start) / SYNAPSE_MS;
        const fade = t <= 1 ? 1 : 1 - (t - 1) / 0.4;
        const points = [pulse.from, ...pulse.path.map((i) => view[i]).filter(Boolean), pulse.to];
        const color = tones[pulse.tone];
        const steps = 24;
        g.lineWidth = 2;
        g.strokeStyle = `rgba(${color}, ${0.75 * fade})`;
        g.shadowColor = `rgba(${color}, ${fade})`;
        g.shadowBlur = 12;
        g.beginPath();
        for (let s = 0; s <= steps; s++) {
          const p = pointAlong(points, (Math.min(t, 1) * s) / steps);
          if (s === 0) g.moveTo(p.x, p.y);
          else g.lineTo(p.x, p.y);
        }
        g.stroke();
        if (t <= 1) {
          const head = pointAlong(points, t);
          g.fillStyle = `rgba(${color}, 1)`;
          g.beginPath();
          g.arc(head.x, head.y, 4, 0, Math.PI * 2);
          g.fill();
        }
        g.shadowBlur = 0;
      }
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      nodes = createNodes(nodeCount(width, height), width, height, staticMode ? seededRandom(STATIC_SEED) : undefined);
      draw();
    }

    function draw() {
      const { line, node, gain, tones } = palette();
      // 0 przy spokoju, 1 przy pełnej pracy agenta — steruje jasnością i „oddechem” sieci.
      const heat = staticMode ? STATIC_HEAT : Math.min(1, Math.max(0, (energy - IDLE_SPEED) / 2.6));
      g.clearRect(0, 0, width, height);
      view = nodes.map((n) => project(n, look));

      // Bez ruchu tło to spokojne „gwiazdy” (same węzły z poświatą): przy rzadkich węzłach urwane skrawki linii wyglądałyby jak przypadek.
      if (!staticMode) {
        g.lineWidth = 1;
        for (const { a, b, alpha } of links(view)) {
          // Linia jest tak jasna jak jej dalszy koniec: sieć w głębi blednie.
          const depth = depthAlpha(Math.min(view[a].z, view[b].z));
          g.strokeStyle = `rgba(${line}, ${alpha * depth * (0.2 + 0.4 * heat) * gain})`;
          g.beginPath();
          g.moveTo(view[a].x, view[a].y);
          g.lineTo(view[b].x, view[b].y);
          g.stroke();
        }
      }

      for (const n of view) {
        const distance = Math.hypot(n.x - pointer.x, n.y - pointer.y);
        const near = linkAlpha(distance, POINTER_DISTANCE);
        if (near > 0) {
          g.strokeStyle = `rgba(${node}, ${near * 0.55 * gain})`;
          g.beginPath();
          g.moveTo(pointer.x, pointer.y);
          g.lineTo(n.x, n.y);
          g.stroke();
        }
        const radius = n.r * (1 + 0.5 * heat + near);
        g.fillStyle = `rgba(${node}, ${(0.45 + 0.4 * heat + near * 0.3) * depthAlpha(n.z) * gain})`;
        g.beginPath();
        g.arc(n.x, n.y, radius, 0, Math.PI * 2);
        g.fill();
        if (n.z > NEAR_DEPTH) {
          // Pierwszy plan: miękka poświata nieostrego węzła, tym większa i jaśniejsza, im bliżej.
          g.fillStyle = `rgba(${node}, ${0.1 * depthAlpha(n.z) * gain})`;
          g.beginPath();
          g.arc(n.x, n.y, radius * 3.2, 0, Math.PI * 2);
          g.fill();
        }
        if (heat > 0.15) {
          g.fillStyle = `rgba(${line}, ${0.08 * heat * gain})`;
          g.beginPath();
          g.arc(n.x, n.y, radius * 4, 0, Math.PI * 2);
          g.fill();
        }
      }
      if (pulses.length > 0) drawPulses(performance.now(), tones);
    }

    function tick(now: number) {
      frame = requestAnimationFrame(tick);
      const dt = (now - last) / 1000;
      const state = agentState(root.dataset.agent);
      // Spokój = agent bezczynny, energia na poziomie dryfu i brak impulsów: pomijamy co drugą klatkę (czas się sumuje w dt).
      const calm = state === "idle" && energy - IDLE_SPEED < 0.05 && pulses.length === 0;
      if (calm && dt < CALM_FRAME_S) return;
      last = now;
      energy = easeEnergy(energy, speedFor(state), dt);
      stepNodes(nodes, dt, energy, width, height);
      const onPage = pointer.x >= 0 && pointer.y >= 0 && pointer.x <= width && pointer.y <= height;
      look = easeLook(look, onPage ? pointerLook(pointer, width, height) : idleLook(now), dt);
      draw();
    }

    function start() {
      cancelAnimationFrame(frame);
      if (motionOff() || document.hidden) return;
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

    // Zmiana ruchu (ustawienia albo system) lub motywu działa od razu. Wyłączenie ZAMRAŻA sieć tam, gdzie była (zostają same kropki,
    // bez linii), a włączenie wznawia ją od tego samego miejsca (wracają linie) — układ nie powstaje od nowa, więc nic nie „skacze”.
    function applyMode() {
      staticMode = motionOff();
      if (staticMode) {
        pulses = [];
        look = { x: 0, y: 0 }; // bez ruchu nie ma paralaksy — zostaje sama różnica rozmiaru i jasności warstw
      }
      start();
      draw();
    }
    const attributes = new MutationObserver(applyMode);
    attributes.observe(root, { attributes: true, attributeFilter: ["data-motion", "data-theme"] });

    resize();
    start();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerleave", onPointerLeave);
    document.addEventListener("visibilitychange", start);
    reduceMotion.addEventListener("change", applyMode);
    window.addEventListener(SYNAPSE_EVENT, fire);

    return () => {
      attributes.disconnect();
      window.removeEventListener(SYNAPSE_EVENT, fire);
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", start);
      reduceMotion.removeEventListener("change", applyMode);
    };
  }, []);

  return <canvas ref={canvasRef} className="neural-field" aria-hidden="true" />;
}
