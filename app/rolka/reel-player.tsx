"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";

// Odtwarzanie od początku: nowy klucz montuje scenę od nowa, więc animacje CSS ruszają od zera. Kliknięcie (albo Enter/Spacja na
// przycisku) i klawisz R. Pierwsze odtworzenie startuje samo po załadowaniu strony.
export default function ReelPlayer({ children }: { children: ReactNode }) {
  const [run, setRun] = useState(0);
  const replay = useCallback(() => setRun((value) => value + 1), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "r" || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      replay();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [replay]);

  return (
    <>
      {/* Kliknięcie ekranu odtwarza od początku, ale link „Zacznij za darmo” przechodzi do rejestracji (nie przechwytujemy kliknięcia w <a>). */}
      <div
        className="reel-frame"
        key={run}
        onClick={(event) => {
          if (!(event.target as HTMLElement).closest("a")) replay();
        }}
      >
        {children}
      </div>
      <button type="button" className="reel-replay" onClick={replay}>
        <span className="reel-sr">Odtwórz od początku</span>
      </button>
      <p className="reel-hint" aria-hidden="true">
        Kliknij albo naciśnij R, aby odtworzyć od początku
      </p>
    </>
  );
}
