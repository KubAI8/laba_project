import { MAX_TASK_MS, MAX_TOOL_CALLS, type StopReason } from "./agent-limits.ts";

// Polska liczba mnoga: 1 krok, 2–4 kroki, 5+ kroków (12–14 też „kroków”).
export function plural(n: number, [one, few, many]: [string, string, string]) {
  if (n === 1) return one;
  const lastTwo = n % 100;
  const last = n % 10;
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? few : many;
}

// Mała linijka pod odpowiedzią, np. „4 kroki · 9 wywołań narzędzi · 23,4 s”.
export function formatRunStats(steps: number, toolCalls: number, durationMs: number) {
  return [
    `${steps} ${plural(steps, ["krok", "kroki", "kroków"])}`,
    `${toolCalls} ${plural(toolCalls, ["wywołanie", "wywołania", "wywołań"])} narzędzi`,
    formatSeconds(durationMs),
  ].join(" · ");
}

// „7,2 s” — czas zadania z jedną cyfrą po przecinku (tak samo w statystyce pod odpowiedzią i w pigułce w nagłówku).
export function formatSeconds(durationMs: number) {
  return `${(durationMs / 1000).toLocaleString("pl-PL", { maximumFractionDigits: 1 })} s`;
}

// Zegar „mm:ss” trwającego zadania (do 99:59), np. 7 200 ms → „00:07”.
export function formatClock(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.min(99, Math.floor(total / 60));
  return `${String(minutes).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

// Pierwsze zdanie komunikatu o limicie — zależy od tego, który limit zadziałał.
export function stopMessage(reason: StopReason, steps: number) {
  if (reason === "tools") return `Zatrzymałem się po ${MAX_TOOL_CALLS} wywołaniach narzędzi`;
  if (reason === "time") return `Zatrzymałem się po ${MAX_TASK_MS / 1000} sekundach`;
  return `Zatrzymałem się po ${steps} ${plural(steps, ["kroku", "krokach", "krokach"])}`;
}
