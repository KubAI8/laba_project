// Udawana tabela api_usage: tylko to, czego używa licznik (lib/rate-limit.ts). Zegar można przesuwać.
import type { SupabaseClient } from "@supabase/supabase-js";

export type UsageRow = { id: number; created_at: string; user_id: string; [key: string]: unknown };

export function fakeUsage(rows: UsageRow[] = [], { clock, broken = false }: { clock: () => number; broken?: boolean }) {
  let nextId = 1000;
  const db = {
    from: () => ({
      insert: (values: object) => ({
        select: () => ({
          single: async () => {
            if (broken) return { data: null, error: { message: "baza padła" } };
            const row = { ...values, id: nextId++, created_at: new Date(clock()).toISOString() } as UsageRow;
            rows.push(row);
            return { data: { id: row.id }, error: null };
          },
        }),
      }),
      select: () => ({
        eq: (column: string, value: unknown) => ({
          gte: (_column: string, since: string) => ({
            order: () => ({
              limit: async (count: number) => {
                const found = rows.filter((r) => r[column] === value && r.created_at >= since).sort((a, b) => a.created_at.localeCompare(b.created_at));
                return { data: found.slice(0, count), count: found.length, error: null };
              },
            }),
          }),
        }),
      }),
      delete: () => ({
        eq: async (_column: string, id: number) => {
          rows.splice(rows.findIndex((r) => r.id === id), 1);
          return { error: null };
        },
      }),
    }),
  } as unknown as SupabaseClient;
  return { db, rows };
}
