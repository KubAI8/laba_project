import { tool } from "ai";
import { z } from "zod";
import { fetchedAt } from "./current-time.ts";

// Zmienne, bez których aplikacja nie działa. Narzędzie mówi tylko „tak”/„nie” — nigdy nie zwraca wartości.
export const REQUIRED_ENV = ["OPENROUTER_API_KEY", "OPENROUTER_MODEL", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"] as const;

export function envStatus(env: Record<string, string | undefined> = process.env) {
  return Object.fromEntries(REQUIRED_ENV.map((name) => [name, env[name]?.trim() ? "tak" : "nie"]));
}

// toolNames jako funkcja: lista narzędzi powstaje razem z tym narzędziem, więc czytamy ją dopiero przy wywołaniu.
export function createDiagnosticsTool({ modelId, maxSteps, toolNames }: { modelId: string; maxSteps: number; toolNames: () => string[] }) {
  return tool({
    description:
      "Diagnostyka agenta: nazwa modelu, lista dostępnych narzędzi, limit kroków i czy wymagane zmienne środowiskowe są ustawione (tak/nie). " +
      "Użyj tylko, gdy użytkownik pyta o konfigurację lub działanie agenta („jaki to model?”, „jakie masz narzędzia?”, „diagnostyka”).",
    inputSchema: z.object({}),
    execute: async () => ({
      model: modelId,
      narzedzia: toolNames(),
      limitKrokow: maxSteps,
      zmienneSrodowiskowe: envStatus(),
      pobrano: fetchedAt(),
    }),
  });
}
