"use client";

import { useState, type FormEvent } from "react";
import ThemeToggle from "./theme-toggle";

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

    switch (res.status) {
      case 401:
        setError("Nieprawidłowe hasło.");
        break;
      case 429:
        setError("Za dużo prób. Odczekaj chwilę i spróbuj ponownie.");
        break;
      case 503:
        setError("Logowanie jest chwilowo niedostępne — brak konfiguracji serwera.");
        break;
      default:
        setError("Nie udało się zalogować. Spróbuj ponownie.");
    }
    setIsBusy(false);
  }

  return (
    <main className="login">
      <div className="login-theme">
        <ThemeToggle />
      </div>
      <h1 className="title">Studio Nova · Agent</h1>
      <p className="subtle">Panel dla zespołu. Hasło, proszę — kawa czeka po drugiej stronie.</p>
      <form onSubmit={handleSubmit}>
        {/* Kontener "relative" — oczko jest pozycjonowane względem niego, wewnątrz pola */}
        <div style={{ position: "relative", flex: 1 }}>
          <input
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Hasło zespołu"
            autoFocus
            className="input"
            style={{ width: "100%", paddingRight: 40 }}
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
          className="btn"
        >
          {isBusy ? "Sprawdzam…" : "Zaloguj"}
        </button>
      </form>
      {error && <p className="error">{error}</p>}
    </main>
  );
}
