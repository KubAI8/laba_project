import { getToolName, isToolUIPart, type UIMessage } from "ai";

// Kolejne użycia narzędzi w odpowiedzi, w kolejności wywołań (powtórzenia zostają: 💱 → 💱).
// Wyszukiwanie robi OpenRouter po swojej stronie — czasem w kroku widać tylko źródła, bez części narzędzia.
// Wtedy liczymy jedno wyszukiwanie na krok (step-start dzieli odpowiedź na kroki).
export function toolCallSequence(message: Pick<UIMessage, "parts">): string[] {
  const sequence: string[] = [];
  let searchCountedInStep = false;
  for (const part of message.parts) {
    if (part.type === "step-start") {
      searchCountedInStep = false;
    } else if (isToolUIPart(part)) {
      const name = getToolName(part);
      if (name === "web_search") searchCountedInStep = true;
      sequence.push(name);
    } else if (part.type === "source-url" && !searchCountedInStep) {
      searchCountedInStep = true;
      sequence.push("web_search");
    }
  }
  return sequence;
}
