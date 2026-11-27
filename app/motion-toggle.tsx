"use client";

import { useEffect, useState } from "react";
import { DEFAULT_MOTION, MOTION_KEY, nextMotion, parseMotion, type MotionChoice } from "../lib/motion";

const LABELS: Record<MotionChoice, { icon: string; text: string }> = {
  on: { icon: "≋", text: "Włączony" },
  off: { icon: "▬", text: "Wyłączony" },
};

function readMotion(): MotionChoice {
  try {
    return parseMotion(localStorage.getItem(MOTION_KEY));
  } catch {
    return DEFAULT_MOTION;
  }
}

// Przełącznik ruchu strony (obok motywu w menu ⚙): Włączony ⇄ Wyłączony. Wybór zapisuje się w przeglądarce, a atrybut na <html>
// działa od razu (animacje CSS, sieć w tle). Gdy system wymusza brak ruchu, przycisk jest wyłączony i mówi, dlaczego.
export default function MotionToggle() {
  // Serwer nie zna localStorage — do pierwszego efektu pokazujemy domyślny wybór, potem prawdziwy.
  const [motion, setMotion] = useState<MotionChoice>(DEFAULT_MOTION);
  const [systemReduced, setSystemReduced] = useState(false);
  useEffect(() => {
    setMotion(readMotion());
    setSystemReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  function handleClick() {
    const next = nextMotion(motion);
    setMotion(next);
    if (next === "off") document.documentElement.setAttribute("data-motion", "off");
    else document.documentElement.removeAttribute("data-motion");
    try {
      localStorage.setItem(MOTION_KEY, next);
    } catch {
      // brak dostępu do localStorage — wybór działa do odświeżenia strony
    }
  }

  if (systemReduced) {
    return (
      <button type="button" disabled className="btn btn-ghost btn-small" title="System ma włączone ograniczanie ruchu — ruch jest wyłączony">
        {LABELS.off.icon} Wyłączony (system)
      </button>
    );
  }

  const { icon, text } = LABELS[motion];
  return (
    <button
      type="button"
      onClick={handleClick}
      className="btn btn-ghost btn-small"
      title={`Ruch strony: ${text} — kliknij, aby zmienić (wyłączony = bez animacji i bez ruchomego tła)`}
      aria-label={`Ruch strony: ${text}. Zmień ruch`}
    >
      {icon} {text}
    </button>
  );
}
