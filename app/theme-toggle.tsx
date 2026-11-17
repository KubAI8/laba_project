"use client";

import { useEffect, useState } from "react";
import { THEME_KEY, nextTheme, parseTheme, type ThemeChoice } from "../lib/theme";

const LABELS: Record<ThemeChoice, { icon: string; text: string }> = {
  system: { icon: "🖥️", text: "Auto" },
  light: { icon: "☀️", text: "Jasny" },
  dark: { icon: "🌙", text: "Ciemny" },
};

function readTheme(): ThemeChoice {
  try {
    return parseTheme(localStorage.getItem(THEME_KEY));
  } catch {
    return "system";
  }
}

// Przełącznik: Auto → Jasny → Ciemny → Auto. „Auto” usuwa wpis, więc strona znów słucha systemu.
export default function ThemeToggle() {
  // Serwer nie zna localStorage — do pierwszego efektu pokazujemy „Auto”, potem prawdziwy wybór.
  const [theme, setTheme] = useState<ThemeChoice>("system");
  useEffect(() => setTheme(readTheme()), []);

  function handleClick() {
    const next = nextTheme(theme);
    setTheme(next);
    if (next === "system") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", next);
    try {
      if (next === "system") localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, next);
    } catch {
      // brak dostępu do localStorage — motyw działa do odświeżenia strony
    }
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
