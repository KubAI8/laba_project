"use client";

import { useEffect, type CSSProperties } from "react";
import { BOOT_KEY, BOOT_TOTAL_MS, type BootLine } from "../lib/boot";

// Nakładka startowa (NEXUS 2100). Pokazuje ją CSS, gdy skrypt z <head> oznaczył <html> jako data-boot="pending" (pierwsze wejście
// w tej karcie, bez prefers-reduced-motion). Linie pojawiają się i cała nakładka gaśnie dzięki animacjom CSS (działa nawet bez JS);
// ten komponent tylko zapisuje, że start już był, i sprząta znacznik. Nakładka jest dekoracją (aria-hidden), nie blokuje klików.
export default function BootSequence({ lines }: { lines: BootLine[] }) {
  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.boot !== "pending") return;
    try {
      sessionStorage.setItem(BOOT_KEY, "1");
    } catch {}
    const startedAt = performance.now();
    const timer = setTimeout(() => delete root.dataset.boot, BOOT_TOTAL_MS);
    return () => {
      clearTimeout(timer);
      // Wyjście ze strony w trakcie startu (nie symulowane odmontowanie React Strict Mode tuż po zamontowaniu): bez tego znacznik
      // zostałby na <html> i powrót do czatu odtworzyłby start od nowa.
      if (performance.now() - startedAt > 300) delete root.dataset.boot;
    };
  }, []);

  return (
    <div className="boot" aria-hidden="true">
      <div className="boot-panel">
        {lines.map((line, index) => (
          <div key={line.label} className="boot-line" style={{ "--i": index } as CSSProperties}>
            <span className="boot-label">{line.label}</span>
            <span className="boot-dots" />
            <span className="boot-value" data-tone={line.tone}>
              {line.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
