"use client";

import { useState, type FormEvent } from "react";
import { MIN_PASSWORD_LENGTH } from "../../lib/auth/errors";

// Hasło do logowania e-mailem: przy koncie Google pozwala logować się także adresem e-mail i tym hasłem (to samo konto, te same dane),
// a przy koncie e-mail zmienia hasło. Zapis przez POST /api/profile/password (serwer sprawdza sesję; czyje hasło — wynika tylko z sesji).
// Wynik w tej samej pigułce co komunikaty logowania.
export default function PasswordForm({ email }: { email: string | null }) {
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
        body: JSON.stringify({ haslo: password, powtorz: repeat }),
      });
      if (res.status === 401) {
        window.location.reload(); // sesja wygasła — wracamy do logowania
        return;
      }
      const data = await res.json().catch(() => null);
      if (res.ok) {
        setPassword("");
        setRepeat("");
        setStatus({ ok: true, text: email ? `Hasło ustawione · logujesz się też e-mailem ${email}` : "Hasło ustawione" });
      } else {
        setStatus({ ok: false, text: typeof data?.message === "string" ? data.message : "Nie udało się ustawić hasła. Spróbuj ponownie." });
      }
    } catch {
      setStatus({ ok: false, text: "Brak połączenia z serwerem. Spróbuj ponownie." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="password-title">
      <h2 className="profile-section-title" id="password-title">
        Hasło do logowania e-mailem
      </h2>
      <p className="subtle">
        Konto z Google nie ma hasła w tej aplikacji. Ustaw je, żeby logować się też e-mailem{email ? ` ${email}` : ""} (to samo konto i te
        same dane). Hasło do Google się nie zmienia.
      </p>
      <form className="password-form" onSubmit={handleSubmit}>
        <input
          type={show ? "text" : "password"}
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
          type={show ? "text" : "password"}
          className="input"
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
          placeholder="Powtórz hasło"
          autoComplete="new-password"
          aria-label="Powtórz hasło"
          maxLength={72}
          required
        />
        <div className="password-actions">
          <button type="button" className="btn btn-ghost btn-small" onClick={() => setShow(!show)} aria-pressed={show}>
            {show ? "Ukryj" : "Pokaż"}
          </button>
          <button type="submit" className="btn btn-small" disabled={busy || password === "" || repeat === ""}>
            {busy ? "Zapisuję…" : "Ustaw hasło"}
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
