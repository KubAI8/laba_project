"use client";

import { Fragment, useState, type FormEvent } from "react";
import type { Cost } from "../../lib/cost-format";
import { CostLine, addDailyCost } from "../cost";
import type { PublicMission } from "../../lib/missions";
import { NO_SOURCES_TABLE_TEXT, NO_SOURCES_TEXT, REQUEST_TITLE, formatExecutedAt, reportToText } from "../../lib/mission-texts";
import CopyButton from "./copy-button";
import SavedRuns from "./saved-runs";
import type { SavedRun } from "../../lib/mission-runs";
import MeetingView from "./meeting-view";
import ComparisonView from "./comparison-table";
import MissionSources from "./mission-sources";
import type { MissionReport } from "../../lib/run-mission";

type ApiResponse = { cost?: Cost } & ({ ok: true; report: MissionReport; executedAt: string; saveWarning?: string } | { ok: false; message: string });

export default function MissionRunner({ missions }: { missions: PublicMission[] }) {
  const [selectedId, setSelectedId] = useState(missions[0].id);
  const [values, setValues] = useState<Record<string, string>>({});
  const [added, setAdded] = useState<string[]>([]); // dołożone przyciskiem „+” pola dodatkowe
  const [isBusy, setIsBusy] = useState(false);
  const [report, setReport] = useState<MissionReport | null>(null);
  const [executedAt, setExecutedAt] = useState("");
  const [saveWarning, setSaveWarning] = useState<string | null>(null);
  const [savedTick, setSavedTick] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [cost, setCost] = useState<Cost | null>(null);
  const mission = missions.find((m) => m.id === selectedId) ?? missions[0];

  function select(id: string) {
    setSelectedId(id);
    setValues({});
    setAdded([]);
    setReport(null);
    setError(null);
    setCost(null);
    setSaveWarning(null);
  }

  function openSaved(run: SavedRun) {
    setReport(run.report);
    setExecutedAt(run.createdAt);
    setError(null);
    setCost(null);
    setSaveWarning(null);
  }

  const extras = mission.fields.filter((field) => field.extra);
  const nextExtra = extras.find((field) => !added.includes(field.name));
  const lastExtra = extras.at(-1)?.name;

  function removeExtra(name: string) {
    setAdded((prev) => prev.filter((item) => item !== name));
    setValues((prev) => ({ ...prev, [name]: "" }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isBusy) return;
    setIsBusy(true);
    setReport(null);
    setError(null);
    setCost(null);
    setSaveWarning(null);
    try {
      const res = await fetch("/api/misje", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mission: mission.id, values }),
      });
      const data: ApiResponse | null = await res.json().catch(() => null);
      addDailyCost(data?.cost);
      setCost(data?.cost ?? null);
      if (!data) setError(`Serwer zwrócił nieoczekiwaną odpowiedź (HTTP ${res.status}).`);
      else if ("report" in data) {
        setReport(data.report);
        setExecutedAt(data.executedAt);
        setSaveWarning(data.saveWarning ?? null);
        setSavedTick((tick) => tick + 1);
      }
      else setError(data.message);
    } catch {
      setError("Brak połączenia z serwerem.");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }} role="group" aria-label="Lista misji">
        {missions.map((item) => (
          <div key={item.id}>
          <button
            type="button"
            onClick={() => select(item.id)}
            disabled={isBusy}
            aria-pressed={item.id === mission.id}
            className="panel"
            style={{ width: "100%", textAlign: "left", font: "inherit", color: "inherit", cursor: "pointer" }}
          >
            <strong>{item.name}</strong>
            <div className="subtle">{item.description}</div>
          </button>
          <details style={{ margin: "6px 14px 0" }}>
            <summary className="subtle" style={{ cursor: "pointer" }}>
              Opis misji
            </summary>
            <dl style={{ margin: "6px 0 0" }}>
              {(
                [
                  ["Cel", item.details.goal],
                  ["Dostępne narzędzia", item.details.tools],
                  ["Format wyniku", item.details.output],
                  ["Sprawdź przed użyciem", item.details.check],
                ] as const
              ).map(([term, text]) => (
                <div key={term} style={{ marginBottom: 6 }}>
                  <dt>
                    <strong>{term}</strong>
                  </dt>
                  <dd style={{ margin: 0 }}>{text}</dd>
                </div>
              ))}
            </dl>
          </details>
          </div>
        ))}
      </div>

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {mission.fields.map((field) => (
          <Fragment key={field.name}>
            {(!field.extra || added.includes(field.name)) && (
              <div style={{ display: "flex", alignItems: "flex-end", gap: 8 }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
                <span>{field.label}</span>
                {field.multiline ? (
                  <textarea
                    value={values[field.name] ?? ""}
                    onChange={(e) => setValues((prev) => ({ ...prev, [field.name]: e.target.value }))}
                    placeholder={field.placeholder}
                    maxLength={field.maxLength}
                    rows={12}
                    className="input"
                    style={{ resize: "vertical" }}
                  />
                ) : (
                  <input
                    type="text"
                    value={values[field.name] ?? ""}
                    onChange={(e) => setValues((prev) => ({ ...prev, [field.name]: e.target.value }))}
                    placeholder={field.placeholder}
                    maxLength={field.maxLength}
                    className="input"
                  />
                )}
              </label>
                {field.extra && (
                  <button
                    type="button"
                    onClick={() => removeExtra(field.name)}
                    disabled={isBusy}
                    className="btn btn-ghost btn-small"
                    aria-label={`Usuń pole: ${field.label}`}
                  >
                    ✕
                  </button>
                )}
              </div>
            )}
            {field.name === lastExtra && nextExtra && (
              <button
                type="button"
                onClick={() => setAdded((prev) => [...prev, nextExtra.name])}
                disabled={isBusy}
                className="btn btn-ghost btn-small"
                style={{ alignSelf: "flex-start" }}
              >
                + Dodaj kolejną firmę lub produkt
              </button>
            )}
          </Fragment>
        ))}
        <button type="submit" disabled={isBusy} className="btn" style={{ alignSelf: "flex-end" }}>
          Uruchom misję
        </button>
      </form>

      {isBusy && (
        <div style={{ textAlign: "center" }}>
          <span className="phase-pill" role="status">
            <span aria-hidden="true">◉ </span>Agent pracuje…
          </span>
        </div>
      )}
      {error && <p className="error">Misja się nie udała: {error}</p>}

      {cost && <CostLine cost={cost} />}

      {saveWarning && <p className="warn">{saveWarning}</p>}

      {report && (
        <article className="panel">
          {report.table && <ComparisonView table={report.table} />}
          {report.sections.map((section) => (
            <div key={section.title}>
              <h2 style={{ fontSize: 16 }}>{section.title}</h2>
              {section.items ? (
                <ul>
                  {section.items.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p style={{ whiteSpace: "pre-wrap" }}>{section.text}</p>
              )}
            </div>
          ))}
          {report.request ? (
            <>
              <h2 style={{ fontSize: 16 }}>{REQUEST_TITLE}</h2>
              <p className="warn">{report.request}</p>
            </>
          ) : report.meeting ? (
            <MeetingView meeting={report.meeting} />
          ) : (
            <MissionSources sources={report.sources} emptyText={report.table ? NO_SOURCES_TABLE_TEXT : NO_SOURCES_TEXT} />
          )}
          <p className="subtle">Misja wykonana: {formatExecutedAt(executedAt)}</p>
          <CopyButton key={executedAt} text={reportToText(mission.name, report, executedAt)} />
        </article>
      )}

      {mission.saveRuns && <SavedRuns key={mission.id} missionId={mission.id} refreshKey={savedTick} onOpen={openSaved} />}
    </section>
  );
}
