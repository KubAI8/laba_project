// Atrapa Supabase dla testów rozmów — tylko to, czego używają lib/conversations.ts i lib/conversation-runs.ts.
import type { SupabaseClient } from "@supabase/supabase-js";

export type Row = Record<string, unknown>;

// Pilnuje tego, co prawdziwa baza: unikalny (conversation_id, position), klucz obcy rozmowy i atomowy insert.
// Każde zapytanie oddaje sterowanie (setImmediate), więc dwa zapisy naraz naprawdę się przeplatają.
export function createFakeDb() {
  const tables: Record<string, Row[]> = { conversations: [], messages: [], user_profiles: [], notes: [] };
  let clock = 0;
  let nextId = 0;
  const tick = () => new Date(Date.UTC(2026, 10, 18, 12, 0, clock++)).toISOString();
  const later = () => new Promise<void>((resolve) => setImmediate(resolve));

  const client = {
    from(table: string) {
      const filters: [string, unknown][] = [];
      const orders: [string, boolean][] = [];
      let limit = Infinity;
      let columns = "*";

      const run = async () => {
        await later();
        const rows = tables[table]
          .filter((row) => filters.every(([column, value]) => row[column] === value))
          .sort((a, b) => {
            for (const [column, ascending] of orders) {
              const left = a[column] as string | number;
              const right = b[column] as string | number;
              if (left < right) return ascending ? -1 : 1;
              if (left > right) return ascending ? 1 : -1;
            }
            return 0;
          })
          .slice(0, limit);
        return rows.map((row) =>
          table === "conversations" && columns.includes("messages(count)")
            ? { ...row, messages: [{ count: tables.messages.filter((m) => m.conversation_id === row.id).length }] }
            : row,
        );
      };

      const mutation = (apply: (row: Row) => void) => {
        const conditions: [string, unknown][] = [];
        const chain = {
          eq(column: string, value: unknown) {
            conditions.push([column, value]);
            return chain;
          },
          then(resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) {
            return (async () => {
              await later();
              const matching = tables[table].filter((row) => conditions.every(([column, value]) => row[column] === value));
              for (const row of matching) apply(row);
              return { error: null };
            })().then(resolve, reject);
          },
        };
        return chain;
      };

      const builder = {
        select(value: string) {
          columns = value;
          return builder;
        },
        eq(column: string, value: unknown) {
          filters.push([column, value]);
          return builder;
        },
        order(column: string, options: { ascending: boolean }) {
          orders.push([column, options.ascending]);
          return builder;
        },
        limit(count: number) {
          limit = count;
          return builder;
        },
        async maybeSingle() {
          const rows = await run();
          return { data: rows[0] ?? null, error: null };
        },
        then(resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) {
          return run()
            .then((data) => ({ data, error: null }))
            .then(resolve, reject);
        },
        async upsert(row: Row) {
          await later();
          if (!tables[table].some((existing) => existing.id === row.id)) tables[table].push({ ...row, created_at: tick() });
          return { error: null };
        },
        // update i delete przyjmują kilka .eq() jak w prawdziwym kliencie; wykonują się przy await.
        update(values: Row) {
          return mutation((row) => Object.assign(row, values));
        },
        delete() {
          return mutation((row) => {
            tables[table].splice(tables[table].indexOf(row), 1);
          });
        },
        // Prawdziwy klient przyjmuje jeden obiekt albo tablicę.
        async insert(input: Row | Row[]) {
          const rows = Array.isArray(input) ? input : [input];
          await later();
          const taken = (row: Row, among: Row[]) =>
            among.some((other) => other.conversation_id === row.conversation_id && other.position === row.position);
          // Klucz obcy i unikalny numer dotyczą tylko wiadomości.
          if (table === "messages") {
            for (const [index, row] of rows.entries()) {
              if (!tables.conversations.some((conversation) => conversation.id === row.conversation_id)) {
                return { error: { code: "23503", message: "foreign key" } };
              }
              if (taken(row, tables.messages) || taken(row, rows.slice(0, index))) {
                return { error: { code: "23505", message: "unique" } };
              }
            }
          }
          // id rosnące jak w kolumnie int8 — profil czytamy po najniższym id.
          for (const row of rows) tables[table].push({ ...row, id: table === "messages" ? `m${nextId++}` : ++nextId, created_at: tick() });
          return { error: null };
        },
      };
      return builder;
    },
  };
  return { db: client as unknown as SupabaseClient, tables };
}
