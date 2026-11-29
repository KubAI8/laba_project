"use client";

import { useEffect, useRef, useState } from "react";
import { holdStep, type Held, type LiveStatus } from "../lib/live-status";

// Przytrzymuje żywy stan agenta (lib/live-status.ts → holdStep): każdy jest widoczny dość długo, żeby dało się go przeczytać,
// a po zakończeniu narzędzia zostaje chwilę ze znaczkiem ✓. Timer sprawdza stan ponownie dokładnie wtedy, gdy trzeba.
export function useHeldStatus(live: LiveStatus | null): Held | null {
  const [held, setHeld] = useState<Held | null>(null);
  const heldRef = useRef<Held | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const step = () => {
      const { next, recheckIn } = holdStep(heldRef.current, live, Date.now());
      heldRef.current = next;
      setHeld(next);
      if (recheckIn !== null) timer = setTimeout(step, recheckIn);
    };
    step();
    return () => clearTimeout(timer);
    // Zależność od pól, a nie od obiektu: nowy obiekt z tymi samymi danymi nie powinien restartować kroku.
  }, [live?.tool, live?.detail]); // eslint-disable-line react-hooks/exhaustive-deps
  return held;
}
