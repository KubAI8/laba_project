"use client";

import { useState, type FormEvent } from "react";
import type { Analysis as AnalysisData } from "../lib/analysis";
import type { Cost } from "../lib/cost-format";
import { CostLine, addDailyCost } from "./cost";

type ApiResponse =
  | { ok: true; analysis: AnalysisData; cost?: Cost }
  | { ok: false; code: string; message: string; cost?: Cost };

const CATEGORY_LABELS: Record<AnalysisData["category"], string> = {
  sales: "Sprzedaż (oferta i cena)",
  support: "Wsparcie (problem techniczny)",
  billing: "Płatności (płatność lub zwrot)",
  unknown: "Nierozpoznana sprawa",
};

export default function Analysis() {
  const [message, setMessage] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [result, setResult] = useState<AnalysisData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cost, setCost] = useState<Cost | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (message.trim() === "") return;

    setIsBusy(true);
    // Stary wynik znika od razu — błąd nigdy nie stoi obok poprzedniej, "poprawnej" analizy.
    setResult(null);
    setError(null);
    setCost(null);

    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "analyze", message }),
      });
      const data: ApiResponse | null = await res.json().catch(() => null);

      addDailyCost(data?.cost);
      setCost(data?.cost ?? null);

      if (!data) {
        setError(`Serwer zwrócił nieoczekiwaną odpowiedź (HTTP ${res.status}).`);
      } else if ("analysis" in data) {
        setResult(data.analysis);
      } else {
        setError(data.message);
      }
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
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Wklej wiadomość od klienta — ocenimy ją rzeczowo (no, prawie)."
          rows={6}
          className="input"
          style={{ resize: "vertical" }}
        />
        <button
          type="submit"
          disabled={isBusy || message.trim() === ""}
          className="btn"
          title="Analizuj wiadomość"
          style={{ alignSelf: "flex-end" }}
        >
          {isBusy ? "Analizuję…" : "Analizuj"}
        </button>
      </form>

      {error && (
        <p className="error" style={{ marginTop: 12 }}>Nie udało się przeanalizować: {error}</p>
      )}

      {cost && <CostLine cost={cost} />}

      {result && (
        <dl
          className="panel"
          style={{
            marginTop: 12,
            display: "grid",
            gridTemplateColumns: "max-content 1fr",
            gap: "6px 12px",
          }}
        >
          <dt><strong>Kategoria</strong></dt>
          <dd style={{ margin: 0 }}>{CATEGORY_LABELS[result.category]}</dd>

          <dt><strong>Priorytet</strong></dt>
          <dd style={{ margin: 0, color: result.priority === "high" ? "var(--danger)" : undefined }}>
            {result.priority === "high" ? "Wysoki" : "Normalny"}
          </dd>

          <dt><strong>Status</strong></dt>
          <dd style={{ margin: 0 }}>
            {result.needs_review
              ? "△ Wymaga sprawdzenia przez pracownika"
              : "Szkic — przejrzyj przed wysłaniem"}
          </dd>

          <dt><strong>Szkic</strong></dt>
          <dd style={{ margin: 0, whiteSpace: "pre-wrap" }}>{result.draft}</dd>
        </dl>
      )}
    </section>
  );
}
