import { isToolUIPart, type UIMessage } from "ai";

// Po „Stop” w historii może zostać wywołanie narzędzia bez wyniku (przerwane w trakcie).
// Dostawca modelu odrzuca takie wywołanie w następnym pytaniu — wysyłamy tylko zakończone.
const FINISHED_TOOL_STATES = new Set(["output-available", "output-error", "output-denied"]);

// Znacznik dla modelu: bez niego przerwane pytanie wygląda na czekające na odpowiedź
// i model dokańcza je przy następnej wiadomości. Instrukcja agenta mówi, co z nim zrobić.
export const STOPPED_BY_USER_NOTE = "[Przerwane przez użytkownika]";

type StoppableMessage = UIMessage<{ stoppedByUser?: boolean } | undefined>;

export function prepareHistory<M extends StoppableMessage>(messages: M[]): M[] {
  return messages
    .map((message) => {
      const parts = message.parts.filter((part) => !isToolUIPart(part) || FINISHED_TOOL_STATES.has(part.state));
      if (message.metadata?.stoppedByUser) parts.push({ type: "text", text: STOPPED_BY_USER_NOTE });
      return { ...message, parts };
    })
    .filter((message) => message.role !== "assistant" || message.parts.some((part) => part.type !== "step-start"));
}
