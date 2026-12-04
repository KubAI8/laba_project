"use client";

import { useEffect, useState } from "react";
import type { SavedRun } from "../../lib/mission-runs";
import { formatExecutedAt } from "../../lib/mission-texts";

// Pięć ostatnich zapisanych wykonań misji; kliknięcie otwiera zapisany wynik. `refreshKey` rośnie po każdym nowym wyniku.
export default function SavedRuns({ missionId, refreshKey, onOpen }: { missionId: string; refreshKey: number; onOpen: (run: SavedRun) => void }) {
  const [runs, setRuns] = useState<SavedRun[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/misje?mission=${encodeURIComponent(missionId)}`);
        const data = await res.json().catch(() => null);
        if (cancelled) return;
        if (res.ok && data?.ok) {
          setRuns(data.runs);
          setError(null);
        } else setError(data?.message ?? "Nie udało się wczytać zapisanych wyników.");
      } catch {
        if (!cancelled) setError("Brak połączenia — nie wiem, co jest zapisane.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [missionId, refreshKey]);

  return (
    <section className="panel">
      <h2 style={{ fontSize: 16, marginTop: 0 }}>Ostatnie wykonania</h2>
      {error ? (
        <p className="warn">{error}</p>
      ) : runs === null ? (
        <p className="subtle">Wczytuję…</p>
      ) : runs.length === 0 ? (
        <p className="subtle">Nie ma jeszcze zapisanych wyników.</p>
      ) : (
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          {runs.map((run) => (
            <li key={run.id}>
              <button type="button" onClick={() => onOpen(run)} className="btn btn-ghost btn-small" style={{ width: "100%", textAlign: "left" }}>
                {formatExecutedAt(run.createdAt)}
                {run.report.meeting && ` · zadań: ${run.report.meeting.tasks.length}`}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
