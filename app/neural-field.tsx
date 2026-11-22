"use client";

import { useEffect, useRef } from "react";
import {
  IDLE_SPEED,
  LINK_DISTANCE,
  POINTER_DISTANCE,
  agentState,
  createNodes,
  easeEnergy,
  linkAlpha,
  links,
  nodeCount,
  speedFor,
  stepNodes,
  type Node,
} from "../lib/neural-field";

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

    function palette() {
      const theme = root.dataset.theme;
      const light = theme === "light" || (theme !== "dark" && prefersLight.matches);
      // [kolor linii, kolor węzłów, siła] — jasny motyw dostaje fiolet i mniejszą przezroczystość, żeby nie przeszkadzał w czytaniu.
      return light ? { line: "86, 60, 190", node: "181, 23, 158", gain: 0.5 } : { line: "94, 242, 255", node: "184, 107, 255", gain: 1 };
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
      const { line, node, gain } = palette();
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

    return () => {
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
