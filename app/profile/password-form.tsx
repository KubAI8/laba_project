"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { MIN_PASSWORD_LENGTH } from "../../lib/auth/errors";

// Hasło do logowania e-mailem. Dwa warianty, zależnie od konta (decyduje serwer z danych Supabase):
//  - konto ma już hasło (e-mail albo Google z ustawionym hasłem): „Zmień hasło” — obecne hasło, nowe i powtórzenie;
//  - konto tylko z Google: „Ustaw hasło” z wyjaśnieniem, że to drugi sposób logowania do tego samego konta.
// Zapis przez POST /api/profile/password (serwer sprawdza sesję; czyje hasło — wynika tylko z sesji). Wynik w pigułce jak na logowaniu.
export default function PasswordForm({ email, hasPassword }: { email: string | null; hasPassword: boolean }) {
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch("/api/profile/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ obecne: current, haslo: password, powtorz: repeat }),
      });
      if (res.status === 401) {
        window.location.reload(); // sesja wygasła — wracamy do logowania
        return;
      }
      const data = await res.json().catch(() => null);
      if (res.ok) {
        setCurrent("");
        setPassword("");
        setRepeat("");
        setStatus({
          ok: true,
          text: hasPassword ? "Hasło zmienione" : email ? `Hasło ustawione · logujesz się też e-mailem ${email}` : "Hasło ustawione",
        });
        router.refresh(); // po ustawieniu hasła sekcja przechodzi w „Zmień hasło”
      } else {
        setStatus({ ok: false, text: typeof data?.message === "string" ? data.message : "Nie udało się zapisać hasła. Spróbuj ponownie." });
      }
    } catch {
      setStatus({ ok: false, text: "Brak połączenia z serwerem. Spróbuj ponownie." });
    } finally {
      setBusy(false);
    }
  }

  const type = show ? "text" : "password";
  return (
    <section aria-labelledby="password-title">
      <h2 className="profile-section-title" id="password-title">
        {hasPassword ? "Zmiana hasła" : "Hasło do logowania e-mailem"}
      </h2>
      {!hasPassword && (
        <p className="subtle">
          Konto z Google nie ma hasła w tej aplikacji. Ustaw je, żeby logować się też e-mailem{email ? ` ${email}` : ""} (to samo konto i
          te same dane). Hasło do Google się nie zmienia.
        </p>
      )}
      <form className="password-form" onSubmit={handleSubmit}>
        {hasPassword && (
          <input
            type={type}
            className="input"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            placeholder="Obecne hasło"
            autoComplete="current-password"
            aria-label="Obecne hasło"
            maxLength={72}
            required
          />
        )}
        <input
          type={type}
          className="input"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={`Nowe hasło (min. ${MIN_PASSWORD_LENGTH} znaków)`}
          autoComplete="new-password"
          aria-label="Nowe hasło"
          minLength={MIN_PASSWORD_LENGTH}
          maxLength={72}
          required
        />
        <input
          type={type}
          className="input"
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
          placeholder="Powtórz nowe hasło"
          autoComplete="new-password"
          aria-label="Powtórz nowe hasło"
          maxLength={72}
          required
        />
        <div className="password-actions">
          <button type="button" className="btn btn-ghost btn-small" onClick={() => setShow(!show)} aria-pressed={show}>
            {show ? "Ukryj" : "Pokaż"}
          </button>
          <button
            type="submit"
            className="btn btn-small"
            disabled={busy || password === "" || repeat === "" || (hasPassword && current === "")}
          >
            {busy ? "Zapisuję…" : hasPassword ? "Zmień hasło" : "Ustaw hasło"}
          </button>
        </div>
      </form>
      {status && (
        <p className="login-status" data-access={status.ok ? "granted" : "failed"} role="status">
          <span aria-hidden="true">{status.ok ? "✓ " : "△ "}</span>
          {status.text}
        </p>
      )}
    </section>
  );
}
