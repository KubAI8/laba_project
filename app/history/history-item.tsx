"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

const RENAME_MAX = 80; // tyle samo co RENAME_MAX w lib/conversations.ts — tam sprawdza serwer, tu tylko pole tekstowe

// Jeden wpis historii: link do rozmowy i menu „⋯” z opcjami „Zmień nazwę” oraz „Usuń”. Daty i liczby formatuje serwer (meta),
// więc przeglądarka nie rozjeżdża się z nim przy hydratacji.
export default function HistoryItem({
  id,
  title,
  meta,
  running,
}: {
  id: string;
  title: string;
  meta: string;
  running: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Menu zamyka się kliknięciem poza nim albo klawiszem Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  async function send(method: "PATCH" | "DELETE", body?: unknown): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/conversations/${id}`, {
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

  function startRename() {
    setMenuOpen(false);
    setDraft(title);
    setError(null);
    setEditing(true);
  }

  async function handleRename(event: FormEvent) {
    event.preventDefault();
    const next = draft.trim();
    if (next === "" || next === title) {
      setEditing(false);
      return;
    }
    if (await send("PATCH", { title: next })) setEditing(false);
  }

  async function handleDelete() {
    setMenuOpen(false);
    if (!window.confirm(`Usunąć rozmowę „${title}”?\nZnikną też wszystkie jej wiadomości i nie da się tego cofnąć.`)) return;
    await send("DELETE");
  }

  return (
    <li>
      <div className="history-row">
        {editing ? (
          <form onSubmit={handleRename} className="history-edit">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
              maxLength={RENAME_MAX}
              autoFocus
              aria-label="Nowa nazwa rozmowy"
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
            <Link href={`/?c=${id}`} prefetch={false} className="history-item">
              <span className="history-title">{title}</span>
              <span className="history-meta">{meta}</span>
            </Link>
            <div className="history-menu" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                disabled={busy}
                className="btn btn-ghost btn-small history-menu-button"
                aria-label={`Opcje rozmowy „${title}”`}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                title="Opcje rozmowy"
              >
                ⋯
              </button>
              {menuOpen && (
                <div className="history-menu-list" role="menu">
                  <button type="button" role="menuitem" onClick={startRename} className="history-menu-item">
                    Zmień nazwę
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleDelete}
                    disabled={running}
                    className="history-menu-item history-menu-danger"
                    title={running ? "Agent jeszcze odpowiada — poczekaj albo kliknij Stop w rozmowie" : undefined}
                  >
                    Usuń
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
      {error && <p className="error" style={{ margin: "4px 0 0" }}>{error}</p>}
    </li>
  );
}
