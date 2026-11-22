import { readFileSync } from "node:fs";

// Odczyt pliku projektu (ścieżka względem katalogu głównego) — wspólny dla testów, które sprawdzają kod źródłowy i style.
export const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
