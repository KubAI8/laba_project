// Limit wywołań modelu i płatnych usług na osobę: jeden licznik w tabeli api_usage, jedno wywołanie = jeden wiersz.
// Tabela ma RLS bez polityk, więc czyta i zapisuje ją klucz secret — dlatego tu, i TYLKO tu, podajemy user_id
// (ze zweryfikowanej sesji, nigdy z przeglądarki ani od modelu).
import type { SupabaseClient } from "@supabase/supabase-js";

export const DEFAULT_RATE_LIMIT = 50;
const WINDOW_MS = 60 * 60 * 1000;

export const LIMIT_UNAVAILABLE_MESSAGE = "Nie mogę teraz sprawdzić limitu wywołań, więc tego nie uruchomię. Spróbuj ponownie za chwilę.";

export function rateLimitPerHour(value: string | undefined = process.env.RATE_LIMIT_PER_HOUR): number {
  const limit = Number(value?.trim());
  return Number.isInteger(limit) && limit > 0 ? limit : DEFAULT_RATE_LIMIT;
}

export type Caller = { id: string; email: string | null };
export type Quota = { ok: true } | { ok: false; status: 429 | 503; message: string; retryAfterSeconds?: number };

const unavailable: Quota = { ok: false, status: 503, message: LIMIT_UNAVAILABLE_MESSAGE };

// Najpierw dopisuje wiersz, potem liczy: dzięki temu kilkadziesiąt zapytań wysłanych naraz też nie przejdzie ponad limit.
// Wywołanie ponad limit zabiera swój wiersz z powrotem. Gdy licznika nie da się odczytać albo zapisać — odmowa.
export async function consumeQuota(
  db: SupabaseClient | null,
  caller: Caller | null,
  endpoint: string,
  model: string | undefined,
  limit: number = rateLimitPerHour(),
  now: number = Date.now(),
): Promise<Quota> {
  if (!db || !caller) return unavailable;
  try {
    const added = await db
      .from("api_usage")
      .insert({ user_id: caller.id, user_email: caller.email, endpoint, model: model ?? null, input_tokens: 0, output_tokens: 0 })
      .select("id")
      .single();
    if (added.error) throw added.error;

    const recent = await db
      .from("api_usage")
      .select("id, created_at", { count: "exact" })
      .eq("user_id", caller.id)
      .gte("created_at", new Date(now - WINDOW_MS).toISOString())
      .order("created_at", { ascending: true })
      .limit(100);
    if (recent.error || typeof recent.count !== "number") throw recent.error ?? new Error("brak liczby wierszy");
    if (recent.count <= limit) return { ok: true };

    const removed = await db.from("api_usage").delete().eq("id", added.data.id);
    if (removed.error) console.warn("Nie udało się cofnąć wpisu ponad limit:", removed.error);
    // Miejsce zwolni się, gdy najstarszy z liczonych wierszy skończy godzinę.
    const others = (recent.data as { id: number; created_at: string }[]).filter((row) => row.id !== added.data.id);
    const frees = others[Math.min(Math.max(recent.count - 1 - limit, 0), others.length - 1)];
    const waitMs = frees ? Date.parse(frees.created_at) + WINDOW_MS - now : WINDOW_MS;
    const minutes = Math.min(60, Math.max(1, Math.ceil(waitMs / 60_000)));
    return {
      ok: false,
      status: 429,
      message: `Limit ${limit} wywołań na godzinę jest wykorzystany. Spróbuj ponownie za ${minutes} min.`,
      retryAfterSeconds: minutes * 60,
    };
  } catch (error) {
    console.warn("Licznik wywołań nie działa:", error);
    return unavailable;
  }
}
