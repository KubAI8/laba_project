// Zapis wykonań misji — na atrapie klienta bazy.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { listMissionRuns, readSavedRun, saveMissionRun } from "../lib/mission-runs.ts";
import { MISSIONS } from "../lib/missions.ts";

const report = { sections: [], sources: [], meeting: { decisions: ["a"], tasks: [], questions: [] } };

test("zapis: tylko mission, input i result; właściciela wypełnia baza", async () => {
  const calls: unknown[] = [];
  const db = { from: (table: string) => ({ insert: async (row: unknown) => (calls.push(table, row), { error: null }) }) };
  await saveMissionRun(db as unknown as SupabaseClient, "notatki", { notatki: "x" }, report);
  assert.deepEqual(calls, ["mission_runs", { mission: "notatki", input: { notatki: "x" }, result: report }]);
});

test("odczyt: pięć najnowszych tej misji; obiekt i napis JSON działają, śmieci są pomijane", async () => {
  const seen: unknown[] = [];
  const rows = [
    { id: 2, created_at: "2026-12-04T10:00:00Z", result: report },
    { id: 1, created_at: "2026-12-03T10:00:00Z", result: JSON.stringify(report) },
    { id: 0, created_at: "2026-12-02T10:00:00Z", result: "zepsute" },
  ];
  const query = {
    select: () => query,
    eq: (...args: unknown[]) => (seen.push(args), query),
    order: (...args: unknown[]) => (seen.push(args), query),
    limit: async (n: number) => (seen.push(n), { data: rows, error: null }),
  };
  const runs = await listMissionRuns({ from: () => query } as unknown as SupabaseClient, "notatki");
  assert.deepEqual(runs.map((run) => run.id), ["2", "1"]);
  assert.deepEqual(seen, [["mission", "notatki"], ["created_at", { ascending: false }], 5]);
  assert.equal(readSavedRun({ id: 1, created_at: "x", result: { ...report, sources: [{ url: "javascript:1", title: "z" }] } }), null);
  assert.deepEqual(MISSIONS.filter((m) => m.saveRuns).map((m) => m.id), ["notatki"]);
});
