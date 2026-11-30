"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "../../lib/auth/client";
import { DEFAULT_AFTER_LOGIN, safeNextPath } from "../../lib/auth/redirect";
import { GENERIC_AUTH_ERROR, MIN_PASSWORD_LENGTH, MISSING_CONFIG_ERROR, authErrorMessage } from "../../lib/auth/errors";
import ThemeToggle from "../theme-toggle";

type Mode = "login" | "signup";

export default function LoginForm({ next = DEFAULT_AFTER_LOGIN }: { next?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  function switchMode(target: Mode) {
    setMode(target);
    setError("");
    setInfo("");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isBusy) return; // drugi Enter w trakcie logowania nie wysyła formularza ponownie
    setError("");
    setInfo("");

    // Sprawdzenie w przeglądarce to tylko wygoda. Prawdziwe minimum ustawia się w Supabase (Auth → hasła).
    if (mode === "signup" && password.length < MIN_PASSWORD_LENGTH) {
      setError(`Hasło jest za krótkie. Użyj co najmniej ${MIN_PASSWORD_LENGTH} znaków.`);
      return;
    }

    // Bez adresu i klucza Supabase przeglądarka nie ma z kim rozmawiać. Mówimy to wprost, zamiast ogólnego „nie udało się”.
    // Wartości NEXT_PUBLIC_* Next wkleja do kodu przy starcie serwera, więc po ich dodaniu serwer trzeba uruchomić od nowa.
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
      setError(MISSING_CONFIG_ERROR);
      return;
    }

    setIsBusy(true);
    // Po udanym wejściu przycisk zostaje zablokowany aż do zmiany strony (inaczej odblokowałby się tuż przed przejściem).
    let leaving = false;
    try {
      const supabase = createClient();
      const credentials = { email: email.trim(), password };

      if (mode === "login") {
        const { error: authError } = await supabase.auth.signInWithPassword(credentials);
        if (authError) {
          setError(authErrorMessage(authError));
          return;
        }
      } else {
        const { data, error: authError } = await supabase.auth.signUp(credentials);
        if (authError) {
          setError(authErrorMessage(authError));
          return;
        }
        // Przy włączonym potwierdzaniu e-maili Supabase nie zwraca błędu dla istniejącego konta,
        // tylko użytkownika bez tożsamości (żeby nie zdradzać, kto ma konto).
        if (data.user && data.user.identities?.length === 0) {
          setError(authErrorMessage({ code: "user_already_exists" }));
          return;
        }
        // Brak sesji = Supabase czeka na kliknięcie linku w e-mailu.
        if (!data.session) {
          setInfo("Konto założone. Kliknij link w wiadomości, którą wysłaliśmy na Twój adres, a potem się zaloguj.");
          setMode("login");
          setPassword("");
          return;
        }
        // Konto powstało i od razu jest sesja: krótko to potwierdzamy, zanim przejdziemy do czatu.
        setInfo("Konto zostało założone. Przechodzę do czatu…");
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }

      // Sesja jest już w ciasteczkach. refresh() każe serwerowi przeczytać je od nowa, zanim pokaże czat.
      leaving = true;
      router.replace(safeNextPath(next) ?? DEFAULT_AFTER_LOGIN);
      router.refresh();
    } catch (caught) {
      console.warn("Logowanie: nieoczekiwany błąd", caught); // widoczne w konsoli przeglądarki, do diagnozy
      setError(GENERIC_AUTH_ERROR);
    } finally {
      if (!leaving) setIsBusy(false);
    }
  }

  const isSignup = mode === "signup";

  return (
    <main className="login">
      <div className="login-theme">
        <ThemeToggle />
      </div>
      <h1 className="title">Agent</h1>
      <p className="subtle">Zaloguj się na swoje konto albo załóż nowe.</p>

      <div className="login-tabs" role="tablist" aria-label="Logowanie i rejestracja">
        <button
          type="button"
          role="tab"
          aria-selected={!isSignup}
          className={`btn btn-ghost btn-small${!isSignup ? " nav-current" : ""}`}
          disabled={isBusy}
          onClick={() => switchMode("login")}
        >
          Zaloguj się
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={isSignup}
          className={`btn btn-ghost btn-small${isSignup ? " nav-current" : ""}`}
          disabled={isBusy}
          onClick={() => switchMode("signup")}
        >
          Załóż konto
        </button>
      </div>

      <form onSubmit={handleSubmit} className="login-form">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="E-mail"
          autoComplete="email"
          autoFocus
          required
          className="input"
        />
        {/* Kontener "relative" — oczko jest pozycjonowane względem niego, wewnątrz pola */}
        <div style={{ position: "relative" }}>
          <input
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={isSignup ? `Hasło (min. ${MIN_PASSWORD_LENGTH} znaków)` : "Hasło"}
            autoComplete={isSignup ? "new-password" : "current-password"}
            required
            className="input"
            style={{ width: "100%", paddingRight: 40 }}
          />
          {/* type="button" — kliknięcie oczka nie wysyła formularza. Oko = „pokaż”, przekreślone oko = „ukryj”. */}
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
        <button type="submit" disabled={isBusy || email === "" || password === ""} className="btn">
          {isBusy ? "Chwileczkę…" : isSignup ? "Załóż konto" : "Zaloguj się"}
        </button>
      </form>
      {info && <p className="subtle" role="status">{info}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </main>
  );
}
