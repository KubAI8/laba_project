"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import RowMenu from "../row-menu";

type Entry = { key: string; label: string; value: string };

// Limity pól tekstowych — te same co w lib/profile.ts, gdzie sprawdza je serwer.
const NAME_MAX = 60;
const VALUE_MAX = 120;

function ProfileRow({
  label,
  value,
  emptyText,
  maxLength,
  busy,
  onSave,
  onDelete,
}: {
  label: string;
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

export default function ProfileEditor({ name, entries }: { name: string | null; entries: Entry[] }) {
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

  const isEmpty = !name && entries.length === 0;
  if (isEmpty) {
    return (
      <div>
        {/* Głosem agenta — jak komunikat pustego czatu. */}
        <p className="empty">
          Pusto jak w kosmosie. Agent nic jeszcze o Tobie nie wie. Napisz mu coś o sobie, np. „mam na imię Ola i lubię
          pierogi” — zapamięta to i zobaczysz tutaj.
        </p>
        <p style={{ textAlign: "center" }}>
          <Link href="/" className="btn btn-small">Wróć do czatu →</Link>
        </p>
      </div>
    );
  }

  return (
    <div>
      {error && <p className="error" style={{ marginBottom: 12 }}>{error}</p>}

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

      <h2 className="profile-section-title">Preferencje</h2>
      {entries.length === 0 ? (
        <p className="subtle">Brak zapisanych preferencji.</p>
      ) : (
        <ul className="profile-list">
          {entries.map((entry) => (
            <ProfileRow
              key={entry.key}
              label={entry.label}
              value={entry.value}
              emptyText=""
              maxLength={VALUE_MAX}
              busy={busy}
              onSave={(value) => call("PATCH", "/api/profile", { klucz: entry.key, wartosc: value })}
              onDelete={confirmThen(`Usunąć „${entry.label}” z profilu?`, () =>
                call("DELETE", `/api/profile?klucz=${encodeURIComponent(entry.key)}`),
              )}
            />
          ))}
        </ul>
      )}

      <p style={{ marginTop: 16 }}>
        <button
          type="button"
          disabled={busy}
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
