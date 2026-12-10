// Udawana baza dla licznika, dziennika zdarzeń i panelu: tylko to, czego używa kod. Zegar można przesuwać.
import type { SupabaseClient } from "@supabase/supabase-js";

export type UsageRow = { id: number; created_at: string; user_id: string; [key: string]: unknown };
type Row = Record<string, any>;

export function fakeUsage(rows: UsageRow[] = [], { clock, broken = false }: { clock: () => number; broken?: boolean }) {
  const tables: Record<string, Row[]> = { api_usage: rows, security_events: [] };
  let nextId = 1000;
  const from = (table: string) => {
    const data = (tables[table] ??= []);
    const filters: ((row: Row) => boolean)[] = [];
    let action: "select" | "insert" | "update" | "delete" = "select";
    let values: Row = {};
    let sort: { column: string; ascending: boolean } | null = null;
    let slice = [0, Infinity];
    let single = false;

    const run = () => {
      if (broken) return { data: null, count: null, error: { message: "baza padła" } };
      if (action === "insert") {
        const row = { ...values, id: nextId++, created_at: new Date(clock()).toISOString() };
        data.push(row);
        return { data: single ? { id: row.id } : [row], error: null };
      }
      const found = data.filter((row) => filters.every((matches) => matches(row)));
      if (action === "update") found.forEach((row) => Object.assign(row, values));
      if (action === "delete") found.forEach((row) => data.splice(data.indexOf(row), 1));
      if (sort) {
        const { column, ascending } = sort;
        found.sort((a, b) => (a[column] < b[column] ? -1 : a[column] > b[column] ? 1 : 0) * (ascending ? 1 : -1));
      }
      return { data: found.slice(slice[0], slice[1]), count: found.length, error: null };
    };

    const query: any = {
      insert: (v: Row) => ((action = "insert"), (values = v), query),
      update: (v: Row) => ((action = "update"), (values = v), query),
      delete: () => ((action = "delete"), query),
      select: () => query,
      single: () => ((single = true), query),
      eq: (column: string, value: unknown) => (filters.push((row) => row[column] === value), query),
      gte: (column: string, value: string) => (filters.push((row) => row[column] >= value), query),
      in: (column: string, list: unknown[]) => (filters.push((row) => list.includes(row[column])), query),
      or: () => query, // w kodzie tylko pomija wiersze bez tokenów, więc suma wychodzi ta sama
      order: (column: string, options: { ascending: boolean }) => ((sort = { column, ascending: options.ascending }), query),
      limit: (count: number) => ((slice = [0, count]), query),
      range: (first: number, last: number) => ((slice = [first, last + 1]), query),
      then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) => Promise.resolve(run()).then(resolve, reject),
    };
    return query;
  };
  return { db: { from } as unknown as SupabaseClient, rows, events: tables.security_events };
}
