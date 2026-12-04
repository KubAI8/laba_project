"use client";

import { useState, type FormEvent } from "react";
import type { Cost } from "../../lib/cost-format";
import { CostLine, addDailyCost } from "../cost";
import { MAX_EMAILS, countPriorities, sortByPriority, splitMarkers } from "../../lib/email-split";
import type { TriageItem, TriagedEmail } from "../../lib/email-triage";

type ApiResponse = { cost?: Cost } & ({ ok: true; results: TriageItem[] } | { ok: false; message: string });

export default function TriageForm() {
  const [text, setText] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [results, setResults] = useState<TriageItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [cost, setCost] = useState<Cost | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isBusy || text.trim() === "") return;
    setIsBusy(true);
    setResults([]);
    setError(null);
    setCost(null);
    try {
      const res = await fetch("/api/email-triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data: ApiResponse | null = await res.json().catch(() => null);
      addDailyCost(data?.cost);
      setCost(data?.cost ?? null);
      if (!data) setError(`Serwer zwrócił nieoczekiwaną odpowiedź (HTTP ${res.status}).`);
      else if ("results" in data) setResults(data.results);
      else setError(data.message);
    } catch {
      setError("Brak połączenia z serwerem.");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <section>
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`Wklej maile (najwyżej ${MAX_EMAILS}), oddzielone linią z samymi trzema myślnikami: ---`}
          aria-label="Maile do posortowania"
          rows={14}
          className="input"
          style={{ resize: "vertical" }}
        />
        <button type="submit" disabled={isBusy || text.trim() === ""} className="btn" style={{ alignSelf: "flex-end" }}>
          Posortuj
        </button>
      </form>

      {/* Ta sama pigułka stanu agenta co w nagłówku czatu. */}
      {isBusy && (
        <div style={{ marginTop: 12, textAlign: "center" }}>
          <span className="phase-pill" role="status">
            <span aria-hidden="true">◉ </span>Agent sortuje…
          </span>
        </div>
      )}
      {error && <p className="error" style={{ marginTop: 12 }}>{error}</p>}

      {cost && <CostLine cost={cost} />}
      {results.length > 0 && <Summary results={results} />}

      <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 12 }}>
        {sortByPriority(results).map(({ item, number }) =>
          item.ok === true ? (
            <EmailCard key={number} number={number} email={item.email} warning={(item as { warning?: string }).warning} />
          ) : (
            <article key={number} className="panel">
              <strong>Mail {number}</strong>
              <div className="subtle">{(item as { preview: string }).preview}</div>
              <p className="error">Nie udało się przetworzyć tego maila: {(item as { message: string }).message}</p>
            </article>
          ),
        )}
      </div>
    </section>
  );
}

function Summary({ results }: { results: TriageItem[] }) {
  const counts = countPriorities(results);
  return (
    <p className="panel" role="status" style={{ marginTop: 12 }}>
      <strong>Priorytet:</strong> wysoki: {counts.wysoki} · średni: {counts["średni"]} · niski: {counts.niski}
      {counts.nieudane > 0 && ` · nieprzetworzone: ${counts.nieudane}`}
    </p>
  );
}

function EmailCard({ number, email, warning }: { number: number; email: TriagedEmail; warning?: string }) {
  const [copied, setCopied] = useState<"ok" | "failed" | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(email.szkic);
      setCopied("ok");
    } catch {
      setCopied("failed");
    }
  }

  return (
    <article className="panel">
      <strong>
        Mail {number}: {email.temat}
      </strong>
      <div className="subtle">Nadawca: {email.nadawca}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, margin: "8px 0" }}>
        <span className="tool-chip">Kategoria: {email.kategoria}</span>
        <span className="tool-chip" style={{ color: email.priorytet === "wysoki" ? "var(--danger)" : undefined }}>
          Priorytet: {email.priorytet}
        </span>
      </div>
      <div className="subtle">{email.uzasadnienie}</div>
      <p style={{ whiteSpace: "pre-wrap" }}>
        {splitMarkers(email.szkic).map((part, i) =>
          i % 2 === 1 ? (
            <strong key={i} className="warn">
              {part}
            </strong>
          ) : (
            part
          ),
        )}
      </p>
      {email.zrodla.map((title) => (
        <div key={title} className="subtle" style={{ marginBottom: 6 }}>
          <span className="sigil" aria-hidden="true">📎</span> Źródło: {title}
        </div>
      ))}
      {warning && <p className="warn">{warning}</p>}
      <button type="button" onClick={copy} className="btn btn-ghost btn-small">
        Kopiuj szkic
      </button>
      <span className="subtle" role="status" style={{ marginLeft: 8 }}>
        {copied === "ok" ? "Skopiowano" : copied === "failed" ? "Nie udało się skopiować — zaznacz tekst ręcznie." : ""}
      </span>
    </article>
  );
}
