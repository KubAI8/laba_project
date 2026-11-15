"use client";

import { useState, type FormEvent } from "react";

export default function Login() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setIsBusy(true);
    setError("");

    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });

    if (res.ok) {
      // Cookie sesji już ustawione — przeładowanie pokaże czat.
      window.location.reload();
      return;
    }

    // TODO(human): ustaw komunikat błędu (setError) zależnie od res.status: 401, 429, 503
    switch(res.status) {
	case 401:
		setError("Nieprawidlowe rzes zrobil!");
		break;
	case 429:
		setError("wrzuc na luss!");
		break;
	case 503:
		setError("ech o czyms zapomniales");
		break;
	default:
		setError("ic sobie!")
    }
    setIsBusy(false);
  }

  return (
    <main style={{ maxWidth: 400, margin: "80px auto", padding: "0 16px" }}>
      <h1>Znowu Ty? A ic pan!</h1>
      <form onSubmit={handleSubmit} style={{ display: "flex", gap: 8 }}>
        {/* Kontener "relative" — oczko jest pozycjonowane względem niego, wewnątrz pola */}
        <div style={{ position: "relative", flex: 1 }}>
          <input
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Try me"
            autoFocus
            style={{ width: "100%", padding: 8, paddingRight: 36, boxSizing: "border-box" }}
          />
          {/* type="button" — kliknięcie oczka nie wysyła formularza */}
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? "Ukryj hasło" : "Pokaż hasło"}
            title={showPassword ? "Ukryj hasło" : "Pokaż hasło"}
            style={{
              position: "absolute",
              right: 4,
              top: "50%",
              transform: "translateY(-50%)",
              background: "none",
              border: "none",
              cursor: "pointer",
              padding: 4,
            }}
          >
            {showPassword ? "🙈" : "👁"}
          </button>
        </div>
        <button
          type="submit"
          disabled={isBusy || password === ""}
          style={{ padding: "8px 16px" }}
        >
          Wyjdz!
        </button>
      </form>
      {error && <p style={{ color: "#b00020" }}>{error}</p>}
    </main>
  );
}
