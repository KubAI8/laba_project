"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createClient } from "../../lib/auth/client";
import { DEFAULT_AFTER_LOGIN, safeNextPath } from "../../lib/auth/redirect";
import { MIN_PASSWORD_LENGTH, MISSING_CONFIG_ERROR, authErrorMessage } from "../../lib/auth/errors";
import { AccountMenu } from "../site-nav";
import { BOOT_KEY } from "../../lib/boot";
import { ACCESS_GLYPHS, ACCESS_LABELS, ACCESS_SR_HINTS, GRANTED_MS, LOGOUT_FLAG, SHAKE_MS, accessFor, retryAfterSeconds, type Access } from "../../lib/access-status";
import { formatClock } from "../../lib/run-stats";
import { motionDisabled } from "../../lib/motion";
import { PRODUCT_NAME } from "../../lib/landing";

type Mode = "login" | "signup";

export default function LoginForm({
  next = DEFAULT_AFTER_LOGIN,
  oauthError = null,
  initialMode = "login",
}: {
  next?: string;
  oauthError?: string | null;
  initialMode?: Mode;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // Skaner dostępu: stan formularza (skanuję / odrzucony / przyznany / blokada / błąd), drżenie pola po złych danych i odliczanie blokady.
  // detail = konkretny komunikat po polsku (np. „Konto z tym adresem już istnieje”), który zastępuje domyślny napis pigułki.
  // Powrót z nieudanego albo anulowanego logowania przez Google: od razu pigułka błędu z komunikatem po polsku (lib/auth/errors.ts).
  const [access, setAccess] = useState<Access>(oauthError ? "failed" : "idle");
  const [detail, setDetail] = useState(oauthError ?? "");
  const [shake, setShake] = useState(false);
  const [lockUntil, setLockUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);
  // Odliczanie blokady: co sekundę odświeża pigułkę, a po upływie czasu wraca do stanu spoczynku (można próbować ponownie).
  useEffect(() => {
    if (access !== "locked") return;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (current >= lockUntil) setAccess("idle");
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [access, lockUntil]);
  // Stan skanera dostępny dla reszty strony (Rdzeń w tle reaguje na skanowanie, dobre i złe dane); po wyjściu atrybut znika.
  useEffect(() => {
    const root = document.documentElement;
    if (access === "idle") delete root.dataset.access;
    else root.dataset.access = access;
    return () => {
      delete root.dataset.access;
    };
  }, [access]);
  // Po wylogowaniu (znacznik z app/actions.ts) pigułka mówi „Wylogowano”; znika, gdy zaczynasz wpisywać dane.
  useEffect(() => {
    try {
      if (sessionStorage.getItem(LOGOUT_FLAG)) {
        sessionStorage.removeItem(LOGOUT_FLAG);
        setAccess("loggedout");
      }
    } catch {}
  }, []);
  // Ekran logowania = nowa sesja: po udanym wejściu sekwencja startu ma się pokazać ponownie (także po wylogowaniu w tej samej karcie).
  useEffect(() => {
    try {
      sessionStorage.removeItem(BOOT_KEY);
    } catch {}
  }, []);

  // Pigułka z konkretnym komunikatem (rejestracja, brak konfiguracji): stan wizualny + własny tekst.
  function show(state: Access, message = "") {
    setAccess(state);
    setDetail(message);
    if (state === "denied") {
      setShake(true);
      timers.current.push(setTimeout(() => setShake(false), SHAKE_MS));
    }
  }

  function switchMode(target: Mode) {
    setMode(target);
    show("idle");
  }

  // Sesja jest już w ciasteczkach. refresh() każe serwerowi przeczytać je od nowa, zanim pokaże czat.
  // „Dostęp przyznany” jest widoczny przez chwilę (bez ruchu przechodzimy od razu).
  function enter() {
    router.replace(safeNextPath(next) ?? DEFAULT_AFTER_LOGIN);
    router.refresh();
  }
  function enterAfterGrant(delayMs: number) {
    if (motionDisabled()) enter();
    else timers.current.push(setTimeout(enter, delayMs));
  }

  async function handleLogin() {
    setIsBusy(true);
    setAccess("scanning");
    setDetail("");

    let res: Response;
    try {
      // Logowanie idzie przez serwer: tylko on liczy próby i blokuje po 5 błędach (app/api/auth/login/route.ts).
      res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
    } catch {
      // Brak połączenia: bez tego skaner i przycisk zostałyby na zawsze w stanie „sprawdzam”.
      setAccess("failed");
      setIsBusy(false);
      return;
    }

    const state = accessFor(res);
    setAccess(state);

    if (res.ok) {
      // Przycisk zostaje zablokowany aż do zmiany strony (inaczej odblokowałby się tuż przed przejściem).
      enterAfterGrant(GRANTED_MS);
      return;
    }

    if (state === "denied") {
      setShake(true);
      timers.current.push(setTimeout(() => setShake(false), SHAKE_MS));
    }
    if (state === "locked") {
      // Czas blokady z nagłówka Retry-After (rośnie z kolejnymi seriami błędów): pigułka odlicza go na żywo.
      const current = Date.now();
      setNow(current);
      setLockUntil(current + retryAfterSeconds(res.headers.get("Retry-After")) * 1000);
    }
    // Inne odmowy (np. niepotwierdzony e-mail) niosą polski komunikat w odpowiedzi serwera.
    if (state === "failed") {
      const body = await res.json().catch(() => null);
      if (typeof body?.message === "string") setDetail(body.message);
    }
    setIsBusy(false);
  }

  async function handleSignup() {
    // Sprawdzenie w przeglądarce to tylko wygoda. Prawdziwe minimum ustawia się w Supabase (Auth → hasła).
    if (password.length < MIN_PASSWORD_LENGTH) {
      show("denied", `Hasło jest za krótkie. Użyj co najmniej ${MIN_PASSWORD_LENGTH} znaków.`);
      return;
    }
    // Bez adresu i klucza Supabase przeglądarka nie ma z kim rozmawiać. Wartości NEXT_PUBLIC_* Next wkleja do kodu przy starcie
    // serwera, więc po ich dodaniu serwer trzeba uruchomić od nowa.
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
      show("unavailable", MISSING_CONFIG_ERROR);
      return;
    }

    setIsBusy(true);
    show("scanning");
    let leaving = false;
    try {
      const { data, error: authError } = await createClient().auth.signUp({ email: email.trim(), password });
      if (authError) {
        // Limit rejestracji po stronie Supabase nie ma odliczania (blokadę z odliczaniem robi tylko logowanie), więc to zwykły błąd.
        show(authError.status === 429 ? "failed" : "denied", authErrorMessage(authError));
        return;
      }
      // Przy włączonym potwierdzaniu e-maili Supabase nie zwraca błędu dla istniejącego konta,
      // tylko użytkownika bez tożsamości (żeby nie zdradzać, kto ma konto).
      if (data.user && data.user.identities?.length === 0) {
        show("denied", authErrorMessage({ code: "user_already_exists" }));
        return;
      }
      // Brak sesji = Supabase czeka na kliknięcie linku w e-mailu.
      if (!data.session) {
        show("granted", "Konto założone. Kliknij link w wiadomości, którą wysłaliśmy na Twój adres, a potem się zaloguj.");
        setMode("login");
        setPassword("");
        return;
      }
      // Konto powstało i od razu jest sesja: krótko to potwierdzamy, zanim przejdziemy do czatu.
      show("granted", "Konto zostało założone. Przechodzę do czatu…");
      leaving = true;
      enterAfterGrant(1500);
    } catch (caught) {
      console.warn("Rejestracja: nieoczekiwany błąd", caught); // widoczne w konsoli przeglądarki, do diagnozy
      show("failed");
    } finally {
      if (!leaving) setIsBusy(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isBusy) return; // drugi Enter w trakcie logowania nie wysyła formularza ponownie
    if (mode === "login") await handleLogin();
    else await handleSignup();
  }

  const isSignup = mode === "signup";
  // Zwykła pigułka pokazuje napis stanu; konkretny komunikat (detail) go zastępuje, a podpowiedź dla czytnika ekranu jest wtedy zbędna.
  const label = detail || (access !== "idle" ? ACCESS_LABELS[access] : "");

  return (
    <main className="login">
      <div className="login-theme">
        <AccountMenu withLogout={false} />
      </div>
      <h1 className="title">{PRODUCT_NAME}</h1>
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

      <form onSubmit={handleSubmit} className={shake ? "login-form login-shake" : "login-form"}>
        <input
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setAccess((current) => (current === "loggedout" ? "idle" : current));
          }}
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
            onChange={(e) => {
              setPassword(e.target.value);
              setAccess((current) => (current === "loggedout" ? "idle" : current));
            }}
            placeholder={isSignup ? `Hasło (min. ${MIN_PASSWORD_LENGTH} znaków)` : "Hasło"}
            autoComplete={isSignup ? "new-password" : "current-password"}
            required
            className="input"
            style={{ width: "100%", paddingRight: 40 }}
          />
          {/* Linia skanująca przebiega nad polem, dopóki sprawdzamy dane (bez ruchu: stały, delikatny odcień pola). */}
          {access === "scanning" && <span className="scan-line" aria-hidden="true" />}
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
          {isBusy ? "Sprawdzam…" : isSignup ? "Załóż konto" : "Zaloguj się"}
        </button>
      </form>

      {/* Logowanie przez Google: zwykły formularz POST do /auth/google (start na serwerze, PKCE). Działa i dla istniejących kont,
          i dla nowych (pierwsze logowanie zakłada konto). „next” przechodzi dalej i jest ponownie sprawdzany na serwerze. */}
      <div className="login-divider" aria-hidden="true">
        albo
      </div>
      <form
        action="/auth/google"
        method="post"
        className="login-oauth"
        onSubmit={() => {
          setGoogleBusy(true);
          show("scanning", "Przekierowuję do Google…");
        }}
      >
        <input type="hidden" name="next" value={next} />
        <button type="submit" className="btn btn-ghost login-google" disabled={isBusy || googleBusy}>
          {/* Znak „G” jednobarwny, w kolorze jonu jak sigile w doku (nie kolorowe logo), a napis w typografii HUD (mono, wersaliki). */}
          <span className="sigil" aria-hidden="true">
            <svg viewBox="0 0 48 48" width="14" height="14" fill="currentColor">
              <path d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
            </svg>
          </span>
          {googleBusy ? "Przekierowuję…" : "Zaloguj przez Google"}
        </button>
      </form>
      {/* Stałe miejsce na komunikat: karta ma tę samą wysokość przed i po pojawieniu się pigułki (nic nie „wyłania się znikąd”). */}
      <div className="login-feedback">
        {access !== "idle" && (
          <p className="login-status" data-access={access} role="status">
            <span aria-hidden="true">{ACCESS_GLYPHS[access]} </span>
            {label}
            {/* Odliczanie tylko dla oka: czytnik ekranu nie ma ogłaszać każdej sekundy. */}
            {access === "locked" && (
              <span className="login-countdown" aria-hidden="true">
                {" "}
                {formatClock(Math.max(0, lockUntil - now))}
              </span>
            )}
            {/* Powód tylko dla czytników ekranu: widocznie mówi o nim sama pigułka, a ogłoszenie nie traci informacji. */}
            {!detail && ACCESS_SR_HINTS[access] && <span className="sr-only"> — {ACCESS_SR_HINTS[access]}</span>}
          </p>
        )}
      </div>
    </main>
  );
}
