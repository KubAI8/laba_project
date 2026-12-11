// Odczyt danych panelu administratora kluczem secret. Wołać dopiero po sprawdzeniu, że to administrator (lib/admin-guard.ts).
// Czytamy: konta (Supabase Auth), api_usage (tokeny), security_events (zablokowane próby) i LICZBY rozmów z funkcji SQL
// (baza.sql: admin_conversation_days, admin_conversation_totals). Treści rozmów ani wiadomości tym kluczem nie czytamy (AGENTS.md).
import type { SupabaseClient } from "@supabase/supabase-js";
import { isAdminEmail } from "./admin-emails.ts";
import { buildDashboard, buildUserRows, windowStart, type AuthAccount, type UsageRow } from "./admin-stats.ts";
import { MODEL_PRICES } from "./model-prices.ts";
import { loadOpenRouterPrices } from "./openrouter-prices.ts";
import { BLOCKED_ATTEMPT_KINDS } from "./security-events.ts";

const PAGE = 1000;

async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw error;
    const batch = (data ?? []) as T[];
    rows.push(...batch);
    if (batch.length < PAGE) return rows;
  }
}

// Wszystkie konta z Supabase Auth (strona po stronie). null = nie udało się odczytać.
export async function loadAccounts(db: SupabaseClient): Promise<AuthAccount[] | null> {
  const accounts: AuthAccount[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: PAGE });
    if (error) {
      console.warn("Nie udało się wczytać listy kont:", error);
      return null;
    }
    for (const user of data.users) {
      accounts.push({
        id: user.id,
        email: user.email ?? null,
        created_at: user.created_at,
        last_sign_in_at: user.last_sign_in_at ?? null,
        banned_until: user.banned_until ?? null,
      });
    }
    if (data.users.length < PAGE) return accounts;
  }
}

const loadUsage = (db: SupabaseClient, since: string) =>
  allRows<UsageRow>((from, to) =>
    db.from("api_usage").select("user_id, created_at, model, input_tokens, output_tokens").gte("created_at", since).order("id", { ascending: true }).range(from, to),
  );

// Liczby rozmów z funkcji SQL. Gdy funkcji jeszcze nie ma w bazie (nie wklejono SQL z baza.sql) albo wywołanie się nie uda — null.
async function rpcRows<T>(db: SupabaseClient, name: string, args?: Record<string, unknown>): Promise<T[] | null> {
  const { data, error } = await db.rpc(name, args);
  if (error) {
    console.warn(`Funkcja ${name} nie działa (czy wklejono SQL z baza.sql?):`, error.message);
    return null;
  }
  return (data ?? []) as T[];
}

export async function loadDashboard(db: SupabaseClient, now: number = Date.now(), period: number = 7) {
  const since = windowStart(now, period);
  const [accounts, usage, days, openRouter] = await Promise.all([
    loadAccounts(db),
    loadUsage(db, since),
    rpcRows<{ day: string; n: number | string }>(db, "admin_conversation_days", { since }),
    loadOpenRouterPrices(now),
  ]);
  return buildDashboard({
    now,
    accountDates: accounts ? accounts.map((account) => account.created_at) : null,
    usage,
    conversations: days ? days.map((row) => ({ day: String(row.day).slice(0, 10), n: Number(row.n) })) : null,
    // Ceny z OpenRouter, a ręczne wpisy z lib/model-prices.ts je nadpisują.
    prices: { ...(openRouter ?? {}), ...MODEL_PRICES },
    period,
  });
}

export async function loadUserRows(db: SupabaseClient, adminId: string, now: number = Date.now()) {
  const since = windowStart(now);
  const [accounts, usage, totals, events] = await Promise.all([
    loadAccounts(db),
    loadUsage(db, since),
    rpcRows<{ user_id: string; n: number | string }>(db, "admin_conversation_totals"),
    allRows<{ user_id: string | null }>((from, to) =>
      db.from("security_events").select("user_id").in("kind", BLOCKED_ATTEMPT_KINDS).gte("created_at", since).order("id", { ascending: true }).range(from, to),
    ),
  ]);
  if (!accounts) return null;
  const blockedAttempts = new Map<string, number>();
  for (const event of events) if (event.user_id) blockedAttempts.set(event.user_id, (blockedAttempts.get(event.user_id) ?? 0) + 1);
  return buildUserRows({
    now,
    accounts,
    usage,
    conversationTotals: totals ? new Map(totals.map((row) => [row.user_id, Number(row.n)])) : null,
    blockedAttempts,
    isProtected: (account) => account.id === adminId || isAdminEmail(account.email),
  });
}
