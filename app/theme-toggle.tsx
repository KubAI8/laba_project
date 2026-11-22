"use client";

import { useEffect, useState } from "react";
import { DEFAULT_THEME, THEME_KEY, nextTheme, parseTheme, type ThemeChoice } from "../lib/theme";

const LABELS: Record<ThemeChoice, { icon: string; text: string }> = {
  system: { icon: "🖥️", text: "Auto" },
  light: { icon: "☀️", text: "Jasny" },
  dark: { icon: "🌙", text: "Ciemny" },
};

function readTheme(): ThemeChoice {
  try {
    return parseTheme(localStorage.getItem(THEME_KEY));
  } catch {
    return DEFAULT_THEME;
  }
}

// Przełącznik: Auto → Jasny → Ciemny → Auto. „Auto” zapisuje się jawnie jako „system” (strona słucha systemu),
// bo brak wpisu znaczy „nikt nie wybrał”, czyli ciemny (domyślny).
export default function ThemeToggle() {
  // Serwer nie zna localStorage — do pierwszego efektu pokazujemy domyślny (ciemny), potem prawdziwy wybór.
  const [theme, setTheme] = useState<ThemeChoice>(DEFAULT_THEME);
  useEffect(() => setTheme(readTheme()), []);

  function handleClick() {
    const next = nextTheme(theme);
    setTheme(next);
    if (next === "system") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem(THEME_KEY, next);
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
