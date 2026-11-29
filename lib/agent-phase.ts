// Faza pracy agenta do barwy interfejsu (NEXUS 2100): czat ustawia ją na <html> jako data-phase, a CSS przesuwa poświatę nad sceną.
//   thinking — agent pracuje, ale żadne narzędzie nie jest w toku (model układa odpowiedź)  → plazma (fiolet)
//   tool     — któreś narzędzie jest właśnie wywoływane lub czeka na wynik                   → słońce (bursztyn)
//   done     — agent przed chwilą skończył; krótki błysk na koniec                            → jon (cyjan)
// Bez fazy (idle) interfejs ma swoją spokojną, domyślną barwę.
import { isToolUIPart, type UIMessage } from "ai";

export type AgentPhase = "thinking" | "tool" | "done";

// Napisy pigułki stanu w nagłówku (zwykły element z role="status", więc czytnik ekranu ogłasza zmianę fazy).
export const PHASE_LABELS: Record<AgentPhase, string> = {
  thinking: "Agent myśli",
  tool: "Używa narzędzia",
  done: "Gotowe",
};

// Jak długo po zakończeniu pracy trwa błysk „done”.
export const DONE_GLOW_MS = 2500;

// Narzędzie w toku = jego wejście jeszcze się układa albo jest gotowe, a wyniku nie ma (output-available / output-error to koniec).
export const isRunningState = (state: string): boolean => state === "input-streaming" || state === "input-available";

export function hasRunningTool(parts: UIMessage["parts"]): boolean {
  return parts.some((part) => isToolUIPart(part) && isRunningState(part.state));
}

// Faza trwającej pracy; po jej końcu czat sam ustawia „done” na DONE_GLOW_MS.
export function phaseFor(working: boolean, toolRunning: boolean): AgentPhase | undefined {
  if (!working) return undefined;
  return toolRunning ? "tool" : "thinking";
}
