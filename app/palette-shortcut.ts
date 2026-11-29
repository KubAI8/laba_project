"use client";

import { useEffect, useState } from "react";
import { shortcutLabel } from "../lib/palette";

// Napis skrótu palety zależny od systemu („⌘K” na Macu, „Ctrl K” gdzie indziej). Serwer nie zna platformy, więc do pierwszego
// efektu jest „Ctrl K”, a potem prawdziwy napis.
export function usePaletteShortcut(): string {
  const [label, setLabel] = useState("Ctrl K");
  useEffect(() => {
    setLabel(shortcutLabel(navigator.platform));
  }, []);
  return label;
}
