import type { ToolSet } from "ai";

// Limity jednego zadania agenta (jednej odpowiedzi w czacie) — liczone osobno od kroków modelu.
export const MAX_TOOL_CALLS = 16;
export const MAX_TASK_MS = 60_000;
export const TOOL_TIMEOUT_MS = 10_000;
// Ostatni krok (sama odpowiedź, bez narzędzi) też trwa — wymuszamy go, zanim minie cała minuta.
export const FINAL_ANSWER_RESERVE_MS = 15_000;

export const SOURCE_TIMEOUT_MESSAGE = `Źródło nie odpowiada (brak odpowiedzi w ${TOOL_TIMEOUT_MS / 1000} s).`;
export const REPEATED_FAILURE_MESSAGE =
  "To samo wywołanie już się nie udało — nie ponawiaj go. Napisz, czego nie udało się sprawdzić, i podaj wynik częściowy.";
export const TOOL_LIMIT_MESSAGE = `Wyczerpany limit ${MAX_TOOL_CALLS} wywołań narzędzi w tym zadaniu — odpowiedz na podstawie tego, co już masz.`;

// Dlaczego agent skończył wcześniej: limit kroków, wywołań narzędzi albo czasu.
export type StopReason = "steps" | "tools" | "time";

type Output = Record<string, unknown> | undefined;

// Wspólny limit czasu dla narzędzi agenta i kart podróży: po `ms` zwraca wynik z `onTimeout()`.
// Wyjątek z `work` przechodzi dalej — każde miejsce samo decyduje, jak go opisać.
export async function withTimeout<T>(work: () => T | PromiseLike<T>, ms: number, onTimeout: () => T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(onTimeout()), ms);
  });
  try {
    return await Promise.race([Promise.resolve().then(work), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

const hasError = (output: unknown) => typeof output === "object" && output !== null && "blad" in output;

export function createTaskBudget({ maxSteps, now = Date.now }: { maxSteps: number; now?: () => number }) {
  const startedAt = now();
  let executed = 0;
  let stopReason: StopReason | undefined;
  const failedCalls = new Set<string>();

  return {
    stopReason: () => stopReason,

    // Do prepareStep: powód, dla którego ten krok ma być ostatnim (bez narzędzi), albo undefined.
    finalStepReason(stepNumber: number, toolCallsSoFar: number): StopReason | undefined {
      const reason: StopReason | undefined =
        toolCallsSoFar >= MAX_TOOL_CALLS
          ? "tools"
          : now() - startedAt >= MAX_TASK_MS - FINAL_ANSWER_RESERVE_MS
            ? "time"
            : stepNumber >= maxSteps - 1
              ? "steps"
              : undefined;
      stopReason ??= reason;
      return reason;
    },

    // Nakładka na narzędzia z execute: limit wywołań, 10 s na odpowiedź źródła,
    // wyjątek zamieniony na pole "blad" i blokada ponawiania tego samego nieudanego wywołania.
    guard<T extends ToolSet>(tools: T, skip: string[] = []): T {
      const guarded: ToolSet = {};
      for (const [name, original] of Object.entries(tools)) {
        const execute = original.execute;
        if (!execute || skip.includes(name)) {
          guarded[name] = original;
          continue;
        }
        guarded[name] = {
          ...original,
          execute: async (input: unknown, options: Parameters<typeof execute>[1]) => {
            const key = `${name}:${JSON.stringify(input)}`;
            if (failedCalls.has(key)) return { blad: REPEATED_FAILURE_MESSAGE };
            // Kilka narzędzi w jednym kroku może przekroczyć limit, zanim prepareStep zdąży zareagować.
            if (executed >= MAX_TOOL_CALLS) {
              stopReason ??= "tools";
              return { blad: TOOL_LIMIT_MESSAGE };
            }
            executed++;

            let output: unknown;
            try {
              output = await withTimeout(() => execute(input, options) as Output, TOOL_TIMEOUT_MS, () => ({
                blad: SOURCE_TIMEOUT_MESSAGE,
              }));
            } catch (error) {
              output = { blad: error instanceof Error ? error.message : "Narzędzie zwróciło nieznany błąd." };
            }
            if (hasError(output)) failedCalls.add(key);
            return output;
          },
        } as ToolSet[string];
      }
      return guarded as T;
    },
  };
}
