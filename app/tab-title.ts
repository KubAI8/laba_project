import { withStatus } from "../lib/tab-title.ts";

// Oryginalny tytuł strony zapamiętujemy przy pierwszym ustawieniu stanu, żeby móc go przywrócić (i żeby kolejne stany nie dopisywały
// się jeden do drugiego).
let base: string | null = null;

// Ustawia stan w tytule karty (null = przywróć zwykły tytuł).
export function setTabStatus(text: string | null): void {
  if (typeof document === "undefined") return;
  base ??= document.title;
  document.title = withStatus(base, text);
}

// Stan „gotowe” zostaje w tytule, dopóki karta jest w tle — inaczej zniknąłby, zanim ktokolwiek go zobaczy. Gdy karta wraca na
// pierwszy plan, wraca zwykły tytuł. Przy widocznej karcie nic nie przytrzymujemy: wołający sam przywraca tytuł.
export function holdTabStatusUntilVisible(text: string): void {
  setTabStatus(text);
  if (!document.hidden) return;
  const restore = () => {
    if (document.hidden) return;
    document.removeEventListener("visibilitychange", restore);
    setTabStatus(null);
  };
  document.addEventListener("visibilitychange", restore);
}
