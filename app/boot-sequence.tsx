"use client";

import { useEffect, type CSSProperties } from "react";
import { BOOT_KEY, BOOT_STATIC_MS, BOOT_TOTAL_MS, type BootLine } from "../lib/boot";
import { motionDisabled } from "../lib/motion";

// Nakładka startowa (NEXUS 2100). Pokazuje ją CSS, gdy skrypt z <head> oznaczył <html> jako data-boot="pending" (pierwsze wejście
// w tej karcie). Z ruchem linie pojawiają się, a cała nakładka gaśnie dzięki animacjom CSS; bez ruchu (ustawienie strony albo system)
// te same dane są od razu widoczne i statyczne, a nakładkę zdejmuje po krótkiej chwili ten komponent. Komponent zapisuje też, że
// start już był. Nakładka jest dekoracją (aria-hidden), nie blokuje klików.
export default function BootSequence({ lines }: { lines: BootLine[] }) {
  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.boot !== "pending") return;
    try {
      sessionStorage.setItem(BOOT_KEY, "1");
    } catch {}
    const startedAt = performance.now();
    const timer = setTimeout(() => delete root.dataset.boot, motionDisabled() ? BOOT_STATIC_MS : BOOT_TOTAL_MS);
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
