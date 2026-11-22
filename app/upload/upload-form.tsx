"use client";

import { useState, type FormEvent } from "react";
import { MAX_CONTENT_LENGTH, MAX_TITLE_LENGTH, chunksLabel, validateUpload } from "../../lib/knowledge";

export default function UploadForm() {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaved(null);
    // Te same reguły co na serwerze — pusty tytuł lub treść dostają komunikat od razu, bez zapytania.
    const input = validateUpload({ title, content });
    if (input.ok === false) {
      setError(input.message);
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/knowledge/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: input.title, content: input.content }),
      });
      if (response.status === 401) {
        window.location.reload(); // sesja wygasła — wracamy do logowania
        return;
      }
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) {
        setError(data?.message ?? "Coś poszło nie tak. Spróbuj ponownie.");
        return;
      }
      const backfilled = data.backfilled > 0 ? `. Uzupełniono też embeddingi starszych fragmentów: ${data.backfilled}` : "";
      setSaved(`Zapisano dokument „${data.title}”: ${chunksLabel(data.chunks)}${backfilled}`);
      setTitle("");
      setContent("");
    } catch {
      setError("Brak połączenia z serwerem. Spróbuj ponownie.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="upload-form" noValidate>
      <label className="upload-field">
        <span className="profile-label">Tytuł</span>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={MAX_TITLE_LENGTH}
          placeholder="np. Cennik Studio Nova"
          className="input"
        />
      </label>

      <label className="upload-field">
        <span className="profile-label">Treść</span>
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          maxLength={MAX_CONTENT_LENGTH}
          placeholder="Wklej treść dokumentu. Akapity oddzielaj pustą linią — każdy akapit to osobny fragment."
          className="input upload-content"
        />
        <span className="profile-hint">
          {content.length.toLocaleString("pl-PL")} / {MAX_CONTENT_LENGTH.toLocaleString("pl-PL")} znaków
        </span>
      </label>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {saved && <p className="upload-saved" role="status">{saved}</p>}

      <div>
        <button type="submit" disabled={busy} className="btn">
          {busy ? "Zapisuję…" : "Dodaj do bazy wiedzy"}
        </button>
      </div>
    </form>
  );
}
