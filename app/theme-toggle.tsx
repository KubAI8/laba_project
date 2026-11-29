"use client";

import { useEffect, useState } from "react";
import { DEFAULT_THEME, nextTheme, type ThemeChoice } from "../lib/theme";
import { applyTheme, readTheme } from "./preferences";

const LABELS: Record<ThemeChoice, { icon: string; text: string }> = {
  system: { icon: "◐", text: "Auto" },
  light: { icon: "○", text: "Jasny" },
  dark: { icon: "●", text: "Ciemny" },
};

// Przełącznik: Auto → Jasny → Ciemny → Auto. „Auto” zapisuje się jawnie jako „system” (strona słucha systemu),
// bo brak wpisu znaczy „nikt nie wybrał”, czyli ciemny (domyślny) — zapis i atrybut na <html> robi applyTheme (app/preferences.ts).
export default function ThemeToggle() {
  // Serwer nie zna localStorage — do pierwszego efektu pokazujemy domyślny (ciemny), potem prawdziwy wybór.
  const [theme, setTheme] = useState<ThemeChoice>(DEFAULT_THEME);
  useEffect(() => setTheme(readTheme()), []);

  function handleClick() {
    const next = nextTheme(theme);
    setTheme(next);
    applyTheme(next);
  }

  const { icon, text } = LABELS[theme];
  return (
    <button
      type="button"
      onClick={handleClick}
      className="btn btn-ghost btn-small"
      title={`Motyw: ${text} — kliknij, aby zmienić (Auto = jak w systemie)`}
      aria-label={`Motyw: ${text}. Zmień motyw`}
    >
      {icon} {text}
    </button>
  );
}
