"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  DEFAULT_CHUNK_MODE,
  FIXED_CHUNK_OVERLAP,
  FIXED_CHUNK_SIZE,
  MAX_CONTENT_LENGTH,
  MAX_TITLE_LENGTH,
  STAGE_HINTS,
  STAGE_NAMES,
  STAGE_PROGRESS,
  chunksLabel,
  sameTitle,
  validateUpload,
  type ChunkMode,
  type ImportStage,
} from "../../lib/knowledge";

import ImportPipeline from "../import-pipeline";
import type { Cost } from "../../lib/cost-format";
import { CostLine, addDailyCost } from "../cost";
import { pipelineStates } from "../../lib/import-pipeline";

export type ListedDocument ={ id: number; title: string; addedAt: string; chunks: number };

// Błąd z etapem (np. „tworzenie embeddingów”) i podpowiedzią, co zrobić; walidacja formularza nie ma etapu.
type Problem = { message: string; stage?: ImportStage; hint?: string };

type ImportEvent =
  | { type: "stage"; stage: ImportStage }
  | { type: "done"; ok: true; title: string; chunks: number; backfilled: number; replaced: number; cost?: Cost }
  | { type: "done"; ok: false; message: string; stage: ImportStage; cost?: Cost };

export default function UploadForm({ documents, listFailed }: { documents: ListedDocument[]; listFailed: boolean }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [cost, setCost] = useState<Cost | null>(null);
  const [content, setContent] = useState("");
  const [chunking, setChunking] = useState<ChunkMode>(DEFAULT_CHUNK_MODE);
  const [stage, setStage] = useState<ImportStage | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  // Import, a także usuwanie, blokują przyciski — dokument nie poleci do bazy dwa razy.
  const busy = stage !== null || deletingId !== null;

  async function runImport(input: { title: string; content: string; chunking: ChunkMode }, replace: boolean) {
    setStage("split");
    let lastStage: ImportStage = "split";
    try {
      const response = await fetch("/api/knowledge/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, replace }),
      });
      if (response.status === 401) {
        window.location.reload(); // sesja wygasła — wracamy do logowania
        return;
      }

      // Błędy przed startem (walidacja, konfiguracja, „dokument już istnieje”) to zwykły JSON, a import to strumień zdarzeń.
      if (!response.headers.get("content-type")?.includes("ndjson") || !response.body) {
        const data = await response.json().catch(() => null);
        if (data?.code === "exists" && window.confirm(replaceQuestion(input.title, documents))) {
          await runImport(input, true);
          return;
        }
        setProblem({ message: data?.message ?? "Coś poszło nie tak. Spróbuj ponownie." });
        return;
      }

      let result: Extract<ImportEvent, { type: "done" }> | null = null;
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines.filter(Boolean)) {
          const event = JSON.parse(line) as ImportEvent;
          if (event.type === "stage") {
            lastStage = event.stage;
            setStage(event.stage);
          } else {
            result = event;
          }
        }
        if (done) break;
      }

      addDailyCost(result?.cost);
      setCost(result?.cost ?? null);

      if (!result) {
        // Połączenie urwało się w trakcie — nie wiemy, czy zapis doszedł do końca, więc odsyłamy do listy.
        setProblem({
          message: `Połączenie z serwerem przerwało się podczas etapu „${STAGE_NAMES[lastStage]}”. Nie wiem, czy dokument się zapisał.`,
          hint: "Co zrobić: sprawdź listę dokumentów poniżej — jeśli go nie ma, wklej go ponownie.",
        });
        router.refresh();
      } else if (result.ok === false) {
        setProblem({ message: result.message, stage: result.stage, hint: STAGE_HINTS[result.stage] });
      } else {
        const replaced = result.replaced > 0 ? ", poprzednia wersja zastąpiona" : "";
        const backfilled = result.backfilled > 0 ? `. Uzupełniono też embeddingi starszych fragmentów: ${result.backfilled}` : "";
        setSaved(`Zapisano dokument „${result.title}”: ${chunksLabel(result.chunks)}${replaced}${backfilled}`);
        setTitle("");
        setContent("");
        router.refresh();
      }
    } catch {
      setProblem({
        message: "Brak połączenia z serwerem.",
        hint: "Co zrobić: sprawdź internet i czy serwer działa, potem spróbuj ponownie. Dokumentu nie zmieniaj — formularz zachował Twój tekst.",
      });
    } finally {
      setStage(null);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setSaved(null);
    setCost(null);
    // Te same reguły co na serwerze — pusty tytuł lub treść dostają komunikat od razu, bez zapytania.
    const input = validateUpload({ title, content, chunking });
    if (input.ok === false) {
      setProblem({ message: input.message });
      return;
    }
    setProblem(null);
    const exists = documents.some((doc) => sameTitle(doc.title, input.title));
    if (exists && !window.confirm(replaceQuestion(input.title, documents))) return;
    await runImport({ title: input.title, content: input.content, chunking: input.chunking }, exists);
  }

  async function remove(doc: ListedDocument) {
    if (busy) return;
    if (!window.confirm(`Usunąć dokument „${doc.title}”?\nZnikną też jego fragmenty (${chunksLabel(doc.chunks)}), agent przestanie z niego korzystać i nie da się tego cofnąć.`)) return;
    setSaved(null);
    setProblem(null);
    setDeletingId(doc.id);
    try {
      const response = await fetch(`/api/knowledge/documents/${doc.id}`, { method: "DELETE" });
      if (response.status === 401) {
        window.location.reload();
        return;
      }
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setProblem({ message: data?.message ?? "Nie udało się usunąć dokumentu. Spróbuj ponownie." });
        return;
      }
      router.refresh();
    } catch {
      setProblem({ message: "Brak połączenia z serwerem. Dokument nie został usunięty.", hint: "Co zrobić: sprawdź internet i spróbuj ponownie." });
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <>
      <div className="panel">
        <form onSubmit={submit} className="upload-form" noValidate>
          <label className="upload-field">
            <span className="profile-label">Tytuł</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={MAX_TITLE_LENGTH}
              placeholder="np. Cennik"
              className="input"
            />
            <span className="profile-hint">Tytuł to nazwa źródła. Ten sam tytuł zastępuje poprzednią wersję dokumentu (po potwierdzeniu).</span>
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

          <fieldset className="upload-chunking" disabled={busy}>
            <legend className="profile-label">Sposób dzielenia tekstu</legend>
            <label className="upload-radio">
              <input type="radio" name="chunking" checked={chunking === "paragraphs"} onChange={() => setChunking("paragraphs")} />
              Akapity
            </label>
            <label className="upload-radio">
              <input type="radio" name="chunking" checked={chunking === "fixed"} onChange={() => setChunking("fixed")} />
              Stałe kawałki
            </label>
            <span className="profile-hint">
              {chunking === "paragraphs"
                ? "Każdy akapit (tekst oddzielony pustą linią) to osobny fragment; akapit dłuższy niż 800 znaków jest dzielony na granicy zdania."
                : `Tekst jest cięty co ${FIXED_CHUNK_SIZE} znaków, a kolejne kawałki nachodzą na siebie o ${FIXED_CHUNK_OVERLAP} znaków.`}
            </span>
          </fieldset>

          {/* Potok importu: węzły zapalają się wraz z etapami z serwera; po sukcesie wszystkie gotowe, po błędzie awaria na swoim etapie. */}
          <ImportPipeline states={pipelineStates({ stage, failedAt: problem?.stage, finished: saved !== null })} />
          {stage && (
            <p className="upload-progress" role="status">
              {STAGE_PROGRESS[stage]}
            </p>
          )}
          {problem && (
            <div role="alert">
              <p className="error">
                {problem.stage ? `Import nie udał się na etapie „${STAGE_NAMES[problem.stage]}”. ` : ""}
                {problem.message}
              </p>
              {problem.hint && <p className="profile-hint">{problem.hint}</p>}
            </div>
          )}
          {cost && <CostLine cost={cost} />}
          {saved && (
            <p className="upload-saved" role="status">
              {saved}
            </p>
          )}

          <div>
            <button type="submit" disabled={busy} className="btn">
              {stage ? STAGE_PROGRESS[stage] : "Dodaj do bazy wiedzy"}
            </button>
          </div>
        </form>
      </div>

      <div className="panel">
        <h2 className="upload-heading">Dokumenty w bazie{listFailed ? "" : ` (${documents.length})`}</h2>
        {listFailed ? (
          <p className="empty">Nie udało się wczytać listy dokumentów — brak połączenia z bazą. Sprawdź internet i odśwież stronę.</p>
        ) : documents.length === 0 ? (
          <p className="empty">Baza wiedzy jest pusta. Wklej pierwszy dokument powyżej.</p>
        ) : (
          <ul className="upload-docs">
            {documents.map((doc) => (
              <li key={doc.id} className="upload-doc">
                <div className="profile-text">
                  <span className="profile-value">{doc.title}</span>
                  <span className="profile-hint">
                    Dodano {doc.addedAt} · {chunksLabel(doc.chunks)}
                  </span>
                </div>
                <button type="button" onClick={() => remove(doc)} disabled={busy} className="btn btn-ghost btn-small" title="Usuń dokument z bazy wiedzy">
                  {deletingId === doc.id ? "Usuwam…" : "Usuń"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

function replaceQuestion(title: string, documents: ListedDocument[]) {
  const old = documents.find((doc) => sameTitle(doc.title, title));
  const details = old ? ` (dodany ${old.addedAt}, ${chunksLabel(old.chunks)})` : "";
  return `Dokument „${title}” już jest w bazie${details}.\nZastąpić go nową wersją? Stare fragmenty znikną, zostaną tylko nowe.`;
}
