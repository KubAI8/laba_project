"use client";

import { useChat } from "@ai-sdk/react";
import { useState, type FormEvent } from "react";

export default function Chat() {
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, error } = useChat();

  const isBusy = status === "submitted" || status === "streaming";

  async function handleLogout() {
    await fetch("/api/logout", { method: "POST" });
    window.location.reload();
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
	if (input.trim() === ""){return};
	sendMessage({text: input.trim()});
	setInput("")
  }

  return (
    <main style={{ maxWidth: 600, margin: "40px auto", padding: "0 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1>Agencyja</h1>
        <button type="button" onClick={handleLogout} style={{ padding: "6px 12px" }}>
          Wyjdź
        </button>
      </div>

      <div
        style={{
          border: "1px solid #ccc",
          borderRadius: 8,
          height: 300,
          padding: 12,
          marginBottom: 12,
          overflowY: "auto",
        }}
      >
        {messages.map((message) => (
          <div key={message.id} style={{ marginBottom: 8, whiteSpace: "pre-wrap" }}>
            <strong>{message.role === "user" ? "Ty: " : "AI: "}</strong>
            {message.parts.map((part, i) =>
              part.type === "text" ? <span key={i}>{part.text}</span> : null,
            )}
          </div>
        ))}
        {status === "submitted" && <p style={{ color: "#888" }}>Czekam na odpowiedź…</p>}
      </div>

      {error && (
        <p style={{ color: "#b00020", marginBottom: 12 }}>Błąd: {error.message}</p>
      )}

      <form onSubmit={handleSubmit} style={{ display: "flex", gap: 8 }}>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Prosze nic nie pisz, bo mi sie nie chce odpowiadac..."
          style={{ flex: 1, padding: 8 }}
        />
        <button
          type="submit"
          disabled={isBusy || input.trim() === ""}
          style={{ padding: "8px 16px" }}
        >
          {isBusy ? "Czekaj…" : "Wyślij"}
        </button>
      </form>
    </main>
  );
}
