import { getToolName, isToolUIPart, type UIMessage } from "ai";

// Wywołania narzędzi pogrupowane w kroki agenta (krok = jedno wywołanie modelu).
// Wyszukiwanie robi OpenRouter po swojej stronie — czasem w kroku widać tylko źródła, bez części narzędzia;
// wtedy liczymy jedno wyszukiwanie na krok.
// W jednym kroku model może wywołać kilka narzędzi naraz — np. pogodę dla 6 miast — więc
// liczba wywołań bywa większa niż liczba kroków. Kroki bez narzędzi (sam tekst) pomijamy.
type ToolStep = { name: string; count: number }[];

export function toolSteps(message: Pick<UIMessage, "parts">): ToolStep[] {
  const steps: ToolStep[] = [];
  let current: ToolStep = [];
  const add = (name: string) => {
    const same = current.find((tool) => tool.name === name);
    if (same) same.count++;
    else current.push({ name, count: 1 });
  };
  for (const part of message.parts) {
    if (part.type === "step-start") {
      if (current.length > 0) steps.push(current);
      current = [];
    } else if (isToolUIPart(part)) {
      add(getToolName(part));
    } else if (part.type === "source-url" && !current.some((tool) => tool.name === "web_search")) {
      add("web_search");
    }
  }
  if (current.length > 0) steps.push(current);
  return steps;
}
