"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import RowMenu from "../row-menu";
import { PROFILE_UPDATED_EVENT } from "../../lib/auth/display";

type Entry = { key: string; label: string; hint?: string; value: string | null };

// Limity pól tekstowych — te same co w lib/profile.ts, gdzie sprawdza je serwer.
const NAME_MAX = 60;
const VALUE_MAX = 120;

function ProfileRow({
  label,
  hint,
  value,
  emptyText,
  maxLength,
  busy,
  onSave,
  onDelete,
}: {
  label: string;
  hint?: string;
  value: string | null;
  emptyText: string;
  maxLength: number;
  busy: boolean;
  onSave: (value: string) => Promise<boolean>;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? "");

  async function submit(event: FormEvent) {
    event.preventDefault();
    const next = draft.trim();
    if (next === "" || next === value) {
      setEditing(false);
      return;
    }
    if (await onSave(next)) setEditing(false);
  }

  return (
    <li className="profile-item">
      {editing ? (
        <form onSubmit={submit} className="profile-edit">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
            maxLength={maxLength}
            autoFocus
            aria-label={label}
            placeholder={hint}
            className="input"
          />
          <button type="submit" disabled={busy || draft.trim() === ""} className="btn btn-small">
            Zapisz
          </button>
          <button type="button" onClick={() => setEditing(false)} disabled={busy} className="btn btn-ghost btn-small">
            Anuluj
          </button>
        </form>
      ) : (
        <>
          <div className="profile-text">
            <span className="profile-label">{label}</span>
            <span className="profile-value">{value ?? emptyText}</span>
            {hint && <span className="profile-hint">{hint}</span>}
          </div>
          <RowMenu
            label={`Opcje: ${label}`}
            disabled={busy}
            items={[
              {
                label: value === null ? "Dodaj" : "Popraw",
                onSelect: () => {
                  setDraft(value ?? "");
                  setEditing(true);
                },
              },
              { label: "Usuń", onSelect: onDelete, danger: true, disabled: value === null },
            ]}
          />
        </>
      )}
    </li>
  );
}

export default function ProfileEditor({ name, core, other }: { name: string | null; core: Entry[]; other: Entry[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function call(method: "PATCH" | "DELETE", url: string, body?: unknown): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (response.status === 401) {
        window.location.reload(); // sesja wygasła — wracamy do logowania
        return false;
      }
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(data?.message ?? "Coś poszło nie tak. Spróbuj ponownie.");
        return false;
      }
      router.refresh();
      // Dok (chip z imieniem) czyta profil od nowa — nowe imię widać od razu, bez przeładowania strony.
      window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
      return true;
    } catch {
      setError("Brak połączenia z serwerem. Spróbuj ponownie.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const confirmThen = (question: string, action: () => Promise<boolean>) => () => {
    if (window.confirm(question)) void action();
  };

  // Pusty profil: nic nie podane i żadna preferencja nie ustawiona (puste wiersze preferencji agenta zostają do uzupełnienia).
  const isEmpty = !name && other.length === 0 && core.every((entry) => entry.value === null);

  const renderRows = (rows: Entry[]) => (
    <ul className="profile-list">
      {rows.map((entry) => (
        <ProfileRow
          key={entry.key}
          label={entry.label}
          hint={entry.hint}
          value={entry.value}
          emptyText="— nie ustawiono —"
          maxLength={VALUE_MAX}
          busy={busy}
          onSave={(value) => call("PATCH", "/api/profile", { klucz: entry.key, wartosc: value })}
          onDelete={confirmThen(`Usunąć „${entry.label}” z profilu?`, () =>
            call("DELETE", `/api/profile?klucz=${encodeURIComponent(entry.key)}`),
          )}
        />
      ))}
    </ul>
  );

  return (
    <div>
      {error && <p className="error" style={{ marginBottom: 12 }}>{error}</p>}

      {isEmpty && (
        // Głosem agenta — jak komunikat pustego czatu.
        <p className="empty">
          Pusto jak w kosmosie. Agent nic jeszcze o Tobie nie wie. Napisz mu coś o sobie, np. „mam na imię Ola i lubię
          pierogi” — zapamięta to i zobaczysz tutaj. Możesz też uzupełnić preferencje poniżej.{" "}
          <Link href="/">Wróć do czatu →</Link>
        </p>
      )}

      <h2 className="profile-section-title">Imię</h2>
      <ul className="profile-list">
        <ProfileRow
          label="Imię"
          value={name}
          emptyText="— nie podano —"
          maxLength={NAME_MAX}
          busy={busy}
          onSave={(value) => call("PATCH", "/api/profile", { imie: value })}
          onDelete={confirmThen("Usunąć imię z profilu?", () => call("DELETE", "/api/profile?pole=imie"))}
        />
      </ul>

      <h2 className="profile-section-title">Preferencje agenta</h2>
      {renderRows(core)}

      {other.length > 0 && (
        <>
          <h2 className="profile-section-title">Inne fakty</h2>
          {renderRows(other)}
        </>
      )}

      <p style={{ marginTop: 16 }}>
        <button
          type="button"
          disabled={busy || isEmpty}
          onClick={confirmThen(
            "Wyczyścić cały profil?\nAgent zapomni imię i wszystkie preferencje. Nie da się tego cofnąć.",
            () => call("DELETE", "/api/profile?wszystko=1"),
          )}
          className="btn btn-ghost btn-small row-menu-danger"
        >
          Wyczyść cały profil
        </button>
      </p>
    </div>
  );
}
