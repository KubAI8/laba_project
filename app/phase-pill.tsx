"use client";

import { useEffect, useRef, useState } from "react";
import { PHASE_LABELS, pillLabel, type AgentPhase } from "../lib/agent-phase";
import { holdTabStatusUntilVisible, setTabStatus } from "./tab-title";

// Pigułka stanu agenta w nagłówku: w trakcie pracy zegar i numer kroku, po zakończeniu końcowy czas zadania. Element jest montowany,
// gdy agent zaczyna pracę, i zostaje do końca błysku „gotowe”, więc zegar liczy od początku zadania przez wszystkie fazy.
// Tylko ten mały komponent renderuje się co sekundę (nie cały czat). Czytnik ekranu dostaje wyłącznie nazwę fazy (zmienia się
// rzadko); zegar jest dla oka (aria-hidden), żeby nie był ogłaszany co sekundę. Ten sam tekst trafia do tytułu karty przeglądarki.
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

  const label = pillLabel({ phase, elapsedMs: now - startedAt.current, steps, durationMs });

  // Tytuł karty: stan na żywo; po zakończeniu pracy w tle zostaje, dopóki ktoś nie wróci do karty, a przy widocznej karcie znika
  // razem z pigułką.
  const latest = useRef({ phase, label });
  latest.current = { phase, label };
  useEffect(() => {
    setTabStatus(label);
  }, [label]);
  useEffect(
    () => () => {
      const { phase: lastPhase, label: lastLabel } = latest.current;
      if (lastPhase === "done" && document.hidden) holdTabStatusUntilVisible(lastLabel);
      else setTabStatus(null);
    },
    [],
  );

  return (
    <span className="phase-pill" role="status">
      <span className="sr-only">{PHASE_LABELS[phase]}</span>
      <span aria-hidden="true">{label}</span>
    </span>
  );
}
