"use client";

import { useEffect, useRef, useState } from "react";
import { PHASE_LABELS, pillLabel, type AgentPhase } from "../lib/agent-phase";

// Pigułka stanu agenta w nagłówku: w trakcie pracy zegar i numer kroku, po zakończeniu końcowy czas zadania. Element jest montowany,
// gdy agent zaczyna pracę, i zostaje do końca błysku „gotowe”, więc zegar liczy od początku zadania przez wszystkie fazy.
// Tylko ten mały komponent renderuje się co sekundę (nie cały czat). Czytnik ekranu dostaje wyłącznie nazwę fazy (zmienia się
// rzadko); zegar jest dla oka (aria-hidden), żeby nie był ogłaszany co sekundę.
export default function PhasePill({ phase, steps, durationMs }: { phase: AgentPhase; steps: number; durationMs?: number }) {
  const startedAt = useRef(Date.now());
  const [now, setNow] = useState(() => Date.now());
  const running = phase !== "done";
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);

  return (
    <span className="phase-pill" role="status">
      <span className="sr-only">{PHASE_LABELS[phase]}</span>
      <span aria-hidden="true">{pillLabel({ phase, elapsedMs: now - startedAt.current, steps, durationMs })}</span>
    </span>
  );
}
