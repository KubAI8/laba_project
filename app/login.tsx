"use client";

import { useEffect, useState, type FormEvent } from "react";
import ThemeToggle from "./theme-toggle";
import MotionToggle from "./motion-toggle";
import { BOOT_KEY } from "../lib/boot";

export default function Login() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // Ekran logowania = nowa sesja: po udanym wejściu sekwencja startu ma się pokazać ponownie (także po wylogowaniu w tej samej karcie).
  useEffect(() => {
    try {
      sessionStorage.removeItem(BOOT_KEY);
    } catch {}
  }, []);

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
      // Cookie sesji już ustawione. Po zalogowaniu otwieramy NOWĄ, pustą rozmowę (z holo-kartami), a nie ostatnią z historii —
      // tak samo jak „Nowa rozmowa”: id spoza bazy to pusta rozmowa, która zapisze się dopiero po pierwszej wiadomości.
      window.location.assign(`/?c=${crypto.randomUUID()}`);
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
        <MotionToggle />
        <ThemeToggle />
      </div>
      <h1 className="title">Agent</h1>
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
          {/* type="button" — kliknięcie oczka nie wysyła formularza. Klasyczna ikona: oko = „pokaż”, przekreślone oko = „ukryj”. */}
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? "Ukryj hasło" : "Pokaż hasło"}
            aria-pressed={showPassword}
            title={showPassword ? "Ukryj hasło" : "Pokaż hasło"}
            className="password-toggle"
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {showPassword ? (
                <>
                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                  <line x1="1" y1="1" x2="23" y2="23" />
                </>
              ) : (
                <>
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </>
              )}
            </svg>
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
