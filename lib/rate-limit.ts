// Limity na osobę: liczba wywołań na godzinę i liczba tokenów na dzień. Jedna tabela api_usage, jedno wywołanie = jeden wiersz.
// Tabela ma RLS bez polityk, więc czyta i zapisuje ją klucz secret — dlatego tu, i TYLKO tu, podajemy user_id
// (ze zweryfikowanej sesji, nigdy z przeglądarki ani od modelu).
import type { SupabaseClient } from "@supabase/supabase-js";
import { logSecurityEvent } from "./security-events.ts";
import type { UsageTracker } from "./usage.ts";
import { untilReset, warsawMidnight } from "./warsaw-time.ts";

export const DEFAULT_RATE_LIMIT = 50;
const WINDOW_MS = 60 * 60 * 1000;
export const DEFAULT_DAILY_TOKEN_LIMIT = 10_000;
// Tyle wierszy Supabase oddaje najwyżej w jednej odpowiedzi.
const PAGE = 1000;

export const LIMIT_UNAVAILABLE_MESSAGE = "Nie mogę teraz sprawdzić limitu wywołań, więc tego nie uruchomię. Spróbuj ponownie za chwilę.";

export function rateLimitPerHour(value: string | undefined = process.env.RATE_LIMIT_PER_HOUR): number {
  const limit = Number(value?.trim());
  return Number.isInteger(limit) && limit > 0 ? limit : DEFAULT_RATE_LIMIT;
}

export function dailyTokenLimit(value: string | undefined = process.env.DAILY_TOKEN_LIMIT): number {
  const limit = Number(value?.trim());
  return Number.isInteger(limit) && limit > 0 ? limit : DEFAULT_DAILY_TOKEN_LIMIT;
}

export type Caller = { id: string; email: string | null };

export const ACCOUNT_BLOCKED_MESSAGE = "To konto zostało zablokowane przez administratora.";

// Blokada konta (panel /admin/users, Supabase Auth: banned_until) ma działać od razu, a sama sesja jeszcze przez jakiś czas jest
// ważna (token odświeża się najpóźniej po godzinie). Dlatego przed każdym wywołaniem modelu pytamy Auth o stan konta.
// Gdy Auth nie odpowie, nie zamykamy wszystkim dostępu: blokadę i tak wyegzekwuje Supabase przy odświeżeniu sesji.
export async function accountBlocked(db: SupabaseClient, userId: string, now: number = Date.now()): Promise<boolean> {
  if (!db.auth?.admin?.getUserById) return false;
  try {
    const { data, error } = await db.auth.admin.getUserById(userId);
    if (error) throw error;
    const until = data.user?.banned_until;
    return !!until && Date.parse(until) > now;
  } catch (error) {
    console.warn("Nie udało się sprawdzić blokady konta:", error);
    return false;
  }
}
export type Quota =
  | { ok: true; usageId?: number }
  | { ok: false; status: 403 | 429 | 503; message: string; retryAfterSeconds?: number; kind?: "limit godzinowy" | "limit dzienny" | "zablokowane konto" };

const unavailable: Quota = { ok: false, status: 503, message: LIMIT_UNAVAILABLE_MESSAGE };

// Suma tokenów tej osoby od polskiej północy. Strona po stronie, bo wierszy może być więcej niż jedna odpowiedź bazy.
async function tokensToday(db: SupabaseClient, userId: string, now: number): Promise<number> {
  let sum = 0;
  for (let from = 0; ; from += PAGE) {
    const page = await db
      .from("api_usage")
      .select("input_tokens, output_tokens")
      .eq("user_id", userId)
      .gte("created_at", new Date(warsawMidnight(now)).toISOString())
      .or("input_tokens.gt.0,output_tokens.gt.0")
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1);
    if (page.error) throw page.error;
    const rows = (page.data ?? []) as { input_tokens?: number; output_tokens?: number }[];
    for (const row of rows) sum += (row.input_tokens ?? 0) + (row.output_tokens ?? 0);
    if (rows.length < PAGE) return sum;
  }
}

// Najpierw limit dzienny tokenów (sam odczyt), potem godzinowy.
// W godzinowym najpierw dopisuje wiersz, potem liczy: dzięki temu kilkadziesiąt zapytań wysłanych naraz też nie przejdzie ponad limit.
// Wywołanie ponad limit zabiera swój wiersz z powrotem. Gdy licznika nie da się odczytać albo zapisać — odmowa.
export async function consumeQuota(
  db: SupabaseClient | null,
  caller: Caller | null,
  endpoint: string,
  model: string | undefined,
  limit: number = rateLimitPerHour(),
  now: number = Date.now(),
  dailyLimit: number = dailyTokenLimit(),
): Promise<Quota> {
  if (!db || !caller) return unavailable;
  try {
    if (await accountBlocked(db, caller.id, now)) {
      return { ok: false, status: 403, kind: "zablokowane konto", message: ACCOUNT_BLOCKED_MESSAGE };
    }
    if ((await tokensToday(db, caller.id, now)) >= dailyLimit) {
      const { minutes, text } = untilReset(now);
      return {
        ok: false,
        status: 429,
        kind: "limit dzienny",
        message: `Dzienny limit ${dailyLimit} tokenów się skończył. Odnowi się o północy czasu polskiego (za ${text}).`,
        retryAfterSeconds: minutes * 60,
      };
    }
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
    if (recent.count <= limit) return { ok: true, usageId: added.data.id };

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
      kind: "limit godzinowy",
      message: `Limit ${limit} wywołań na godzinę jest wykorzystany. Spróbuj ponownie za ${minutes} min.`,
      retryAfterSeconds: minutes * 60,
    };
  } catch (error) {
    console.warn("Licznik wywołań nie działa:", error);
    return unavailable;
  }
}

// To, co wołają endpointy i narzędzie obrazów: sprawdza oba limity, zapisuje przekroczenie w dzienniku
// i podpina tracker tokenów pod nowy wiersz.
export async function takeQuota(
  db: SupabaseClient | null,
  caller: Caller | null,
  endpoint: string,
  model: string | undefined,
  usage?: UsageTracker,
): Promise<Quota> {
  const quota = await consumeQuota(db, caller, endpoint, model);
  if (quota.ok === true) {
    if (db && quota.usageId !== undefined) usage?.bind(db, quota.usageId);
  } else if (quota.kind) {
    await logSecurityEvent(db, caller, quota.kind, endpoint);
  }
  return quota;
}
