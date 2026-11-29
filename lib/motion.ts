// Ruch strony (NEXUS 2100): „on” (domyślnie) albo „off”. Wyłączony ruch to spokojny tryb statyczny: tło zastyga w miejscu jako same
// kropki bez linii (po włączeniu wracają linie i ruch od tego samego miejsca; strona wczytana od razu z wyłączonym ruchem ma
// powtarzalny układ), pełny pierścień zamiast krążących łuków, bez dekodowania tekstu, impulsów i sekwencji startu — strona nie
// obciąża wtedy karty graficznej ani baterii.
// Wybór trafia do atrybutu data-motion="off" na <html> (brak atrybutu = ruch włączony). Niezależnie od niego system może wymusić brak
// ruchu przez prefers-reduced-motion — wtedy ruchu nie ma bez względu na ten wybór.
export type MotionChoice = "on" | "off";

export const MOTION_KEY = "nexus-motion";

export const DEFAULT_MOTION: MotionChoice = "on";

export function parseMotion(value: unknown): MotionChoice {
  return value === "off" ? "off" : DEFAULT_MOTION;
}

export function nextMotion(current: MotionChoice): MotionChoice {
  return current === "on" ? "off" : "on";
}

// Czy ruch jest teraz wyłączony (system albo przełącznik w ustawieniach)? Tylko w przeglądarce — do decyzji typu „przewiń płynnie czy skokiem”.
export function motionDisabled(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "off";
}

// Skrypt w <head> (przed pierwszym malowaniem, jak skrypt motywu): ustawia data-motion="off", gdy ruch był wyłączony.
// Brak wpisu, śmieci i zablokowany localStorage dają ruch włączony.
export const MOTION_SCRIPT = `(function(){try{if(localStorage.getItem(${JSON.stringify(MOTION_KEY)})==="off")document.documentElement.setAttribute("data-motion","off")}catch(e){}})()`;
