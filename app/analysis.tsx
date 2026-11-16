"use client";

import { useState, type FormEvent } from "react";
import type { Analysis as AnalysisData } from "../lib/analysis";

type ApiResponse =
  | { ok: true; analysis: AnalysisData }
  | { ok: false; code: string; message: string };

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

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (message.trim() === "") return;

    setIsBusy(true);
    // Stary wynik znika od razu — błąd nigdy nie stoi obok poprzedniej, "poprawnej" analizy.
    setResult(null);
    setError(null);

    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "analyze", message }),
      });
      const data: ApiResponse | null = await res.json().catch(() => null);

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
          placeholder="Wklej wiadomość od klienta…"
          rows={6}
          style={{ padding: 8, fontFamily: "inherit" }}
        />
        <button
          type="submit"
          disabled={isBusy || message.trim() === ""}
          style={{ padding: "8px 16px", alignSelf: "flex-end" }}
        >
          {isBusy ? "Analizuję…" : "Analizuj"}
        </button>
      </form>

      {error && (
        <p style={{ color: "#b00020", marginTop: 12 }}>Błąd analizy: {error}</p>
      )}

      {result && (
        <dl
          style={{
            border: "1px solid #ccc",
            borderRadius: 8,
            padding: 12,
            marginTop: 12,
            display: "grid",
            gridTemplateColumns: "max-content 1fr",
            gap: "6px 12px",
          }}
        >
          <dt><strong>Kategoria</strong></dt>
          <dd style={{ margin: 0 }}>{CATEGORY_LABELS[result.category]}</dd>

          <dt><strong>Priorytet</strong></dt>
          <dd style={{ margin: 0, color: result.priority === "high" ? "#b00020" : undefined }}>
            {result.priority === "high" ? "Wysoki" : "Normalny"}
          </dd>

          <dt><strong>Status</strong></dt>
          <dd style={{ margin: 0 }}>
            {result.needs_review
              ? "⚠️ Wymaga sprawdzenia przez pracownika"
              : "Szkic — przejrzyj przed wysłaniem"}
          </dd>

          <dt><strong>Szkic</strong></dt>
          <dd style={{ margin: 0, whiteSpace: "pre-wrap" }}>{result.draft}</dd>
        </dl>
      )}
    </section>
  );
}
