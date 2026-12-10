// Dane do panelu /admin/security. Czytane kluczem secret — wołać dopiero po sprawdzeniu, że to administrator.
import type { SupabaseClient } from "@supabase/supabase-js";
import { LIMIT_KINDS } from "./security-events.ts";
import { warsawMidnight } from "./warsaw-time.ts";

const PAGE = 1000;
export const LOG_SIZE = 50;
export const TOP_SIZE = 10;

export type SecurityEvent = { id: number; created_at: string; user_email: string | null; kind: string; reason: string };
export type Alert = { email: string; kind: string; last: string };
export type TopUser = { email: string; tokens: number; calls: number };

type UsageRow = { user_id: string; user_email: string | null; input_tokens: number; output_tokens: number };

const nobody = "(brak adresu)";

// Wszystkie wiersze zapytania, strona po stronie (baza oddaje najwyżej 1000 naraz).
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

export async function loadSecurityReport(db: SupabaseClient, now: number = Date.now()) {
  const today = new Date(warsawMidnight(now)).toISOString();
  const columns = "id, created_at, user_email, kind, reason";
  const [log, limits, usage] = await Promise.all([
    db.from("security_events").select(columns).order("created_at", { ascending: false }).limit(LOG_SIZE),
    allRows<SecurityEvent>((from, to) =>
      db.from("security_events").select(columns).in("kind", LIMIT_KINDS).gte("created_at", today).order("id", { ascending: true }).range(from, to),
    ),
    allRows<UsageRow>((from, to) =>
      db.from("api_usage").select("user_id, user_email, input_tokens, output_tokens").gte("created_at", today).order("id", { ascending: true }).range(from, to),
    ),
  ]);
  if (log.error) throw log.error;

  // Jeden alert na osobę i rodzaj limitu, z godziną ostatniego przekroczenia.
  const alerts = new Map<string, Alert>();
  for (const event of limits) {
    const email = event.user_email ?? nobody;
    const key = `${email}|${event.kind}`;
    const seen = alerts.get(key);
    if (!seen || seen.last < event.created_at) alerts.set(key, { email, kind: event.kind, last: event.created_at });
  }

  const users = new Map<string, TopUser>();
  for (const row of usage) {
    const user = users.get(row.user_id) ?? { email: row.user_email ?? nobody, tokens: 0, calls: 0 };
    user.tokens += row.input_tokens + row.output_tokens;
    user.calls += 1;
    users.set(row.user_id, user);
  }

  return {
    events: (log.data ?? []) as SecurityEvent[],
    alerts: [...alerts.values()].sort((a, b) => b.last.localeCompare(a.last)),
    top: [...users.values()].sort((a, b) => b.tokens - a.tokens).slice(0, TOP_SIZE),
  };
}
