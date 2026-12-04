import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { MissionReport } from "./run-mission.ts";

// Zapisane wykonania misji (tabela mission_runs: mission, input, result). Klient bazy należy do ZALOGOWANEJ OSOBY (lib/auth/user-db),
// więc o tym, czyje wiersze widać i kto jest właścicielem nowego, decyduje baza (RLS) — kod nie przekazuje właściciela.
export const RUNS_SHOWN = 5;

export type SavedRun = { id: string; createdAt: string; report: MissionReport };

const savedReport = z.object({
  sections: z.array(z.object({ title: z.string(), text: z.string().optional(), items: z.array(z.string()).optional() })),
  sources: z.array(z.object({ url: z.string().regex(/^https?:\/\//), title: z.string() })),
  meeting: z
    .object({
      decisions: z.array(z.string()),
      tasks: z.array(z.object({ who: z.string(), what: z.string(), due: z.string() })),
      questions: z.array(z.string()),
    })
    .optional(),
});

export async function saveMissionRun(db: SupabaseClient, mission: string, input: Record<string, string>, result: MissionReport) {
  const { error } = await db.from("mission_runs").insert({ mission, input, result });
  if (error) throw error;
}

// Kolumna może być jsonb (obiekt) albo text (napis z JSON). Wiersze o nieznanym kształcie pomijamy.
export function readSavedRun(row: { id?: unknown; created_at?: unknown; result?: unknown }): SavedRun | null {
  let raw = row.result;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  const report = savedReport.safeParse(raw);
  return report.success && typeof row.created_at === "string" ? { id: String(row.id), createdAt: row.created_at, report: report.data } : null;
}

export async function listMissionRuns(db: SupabaseClient, mission: string): Promise<SavedRun[]> {
  const { data, error } = await db
    .from("mission_runs")
    .select("id, created_at, result")
    .eq("mission", mission)
    .order("created_at", { ascending: false })
    .limit(RUNS_SHOWN);
  if (error) throw error;
  return (data ?? []).flatMap((row) => readSavedRun(row) ?? []);
}
