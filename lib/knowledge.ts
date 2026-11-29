import type { SupabaseClient } from "@supabase/supabase-js";

// Baza wiedzy (tabele documents i chunks, funkcja match_chunks). Tylko serwer — klient bazy przychodzi z lib/supabase.ts.

export const KNOWLEDGE_DIR = "docs/baza-wiedzy";
export const MAX_QUERY_LENGTH = 300;
export const DEFAULT_MATCH_COUNT = 3;
export const MAX_MATCH_COUNT = 10;

// Limity formularza /upload — te same sprawdza przeglądarka (komunikat od razu) i serwer.
export const MAX_TITLE_LENGTH = 200;
export const MAX_CONTENT_LENGTH = 20000;
export const MAX_PARAGRAPH_LENGTH = 800;
// Drugi sposób dzielenia: stałe kawałki (długość i zakładka w znakach).
export const FIXED_CHUNK_SIZE = 300;
export const FIXED_CHUNK_OVERLAP = 50;

// „akapity” (jak dotąd) albo „stałe kawałki” — wybiera się na stronie /upload, domyślnie akapity.
export type ChunkMode = "paragraphs" | "fixed";
export const DEFAULT_CHUNK_MODE: ChunkMode = "paragraphs";

export type KnowledgeChunk ={ index: number; content: string };
export type ParsedDocument = { title: string; chunks: KnowledgeChunk[] };

// Dokument markdown → tytuł (nagłówek „# ”) i fragmenty (po jednym na sekcję „## ”).
// Uwagi redakcyjne („> PROPOZYCJA…”) nie trafiają do bazy. Każdy fragment zaczyna się od tytułu i nagłówka sekcji,
// żeby sam wektor „wiedział”, czego dotyczy (np. „Cennik — Faktury i płatność”).
export function parseDocument(markdown: string): ParsedDocument | null {
  const lines = markdown.split(/\r?\n/).filter((line) => !line.startsWith(">"));
  const title = lines.find((line) => line.startsWith("# "))?.slice(2).trim();
  if (!title) return null;

  const sections: { heading: string; body: string[] }[] = [];
  for (const line of lines) {
    if (line.startsWith("## ")) sections.push({ heading: line.slice(3).trim(), body: [] });
    else if (!line.startsWith("# ")) sections.at(-1)?.body.push(line);
  }

  const chunks = sections
    .map(({ heading, body }) => ({ heading, text: body.join("\n").trim() }))
    .filter(({ text }) => text)
    .map(({ heading, text }, index) => ({ index, content: `${title} — ${heading}\n${text}` }));
  return chunks.length ? { title, chunks } : null;
}

// Zapis dokumentu: najpierw nowa wersja, dopiero potem usunięcie starych o tym samym tytule —
// przerwany zapis zostawia poprzednią wersję zamiast pustki.
export async function replaceDocument(
  db: SupabaseClient,
  doc: ParsedDocument,
  embeddings: number[][],
): Promise<{ ok: true; documentId: number; chunks: number } | { ok: false; message: string }> {
  if (embeddings.length !== doc.chunks.length) return { ok: false, message: "Liczba embeddingów nie zgadza się z liczbą fragmentów." };

  const { data: previous, error: previousError } = await db.from("documents").select("id").eq("title", doc.title);
  if (previousError) return { ok: false, message: previousError.message };

  const { data: created, error: createError } = await db.from("documents").insert({ title: doc.title }).select("id").single();
  if (createError || !created) return { ok: false, message: createError?.message ?? "Nie udało się zapisać dokumentu." };

  const rows = doc.chunks.map((chunk, i) => ({
    document_id: created.id,
    chunk_index: chunk.index,
    content: chunk.content,
    embedding: embeddings[i],
  }));
  const { error: chunksError } = await db.from("chunks").insert(rows);
  if (chunksError) {
    await db.from("documents").delete().eq("id", created.id);
    return { ok: false, message: chunksError.message };
  }

  const oldIds = (previous ?? []).map((row) => row.id);
  if (oldIds.length) {
    await db.from("chunks").delete().in("document_id", oldIds);
    await db.from("documents").delete().in("id", oldIds);
  }
  return { ok: true, documentId: created.id, chunks: rows.length };
}

export type KnowledgeMatch = { id: number; document_id: number; title: string; content: string; similarity: number };

export async function searchKnowledge(
  db: SupabaseClient,
  queryEmbedding: number[],
  count = DEFAULT_MATCH_COUNT,
): Promise<{ ok: true; matches: KnowledgeMatch[] } | { ok: false; message: string }> {
  const matchCount = Math.min(Math.max(Math.trunc(count) || DEFAULT_MATCH_COUNT, 1), MAX_MATCH_COUNT);
  const { data, error } = await db.rpc("match_chunks", { query_embedding: queryEmbedding, match_count: matchCount });
  if (error) return { ok: false, message: error.message };
  return { ok: true, matches: (data ?? []) as KnowledgeMatch[] };
}

// ---------- wklejanie dokumentów (strona /upload), na razie bez embeddingów ----------

export function validateUpload(
  input: unknown,
): { ok: true; title: string; content: string; chunking: ChunkMode } | { ok: false; message: string } {
  const raw = input && typeof input === "object" ? (input as { title?: unknown; content?: unknown; chunking?: unknown }) : {};
  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  const content = typeof raw.content === "string" ? raw.content.trim() : "";
  if (!title) return { ok: false, message: "Podaj tytuł dokumentu." };
  if (title.length > MAX_TITLE_LENGTH) return { ok: false, message: `Tytuł jest za długi: najwyżej ${MAX_TITLE_LENGTH} znaków.` };
  if (!content) return { ok: false, message: "Wklej treść dokumentu." };
  if (content.length > MAX_CONTENT_LENGTH) {
    return { ok: false, message: `Treść jest za długa: najwyżej ${MAX_CONTENT_LENGTH.toLocaleString("pl-PL")} znaków.` };
  }
  if (raw.chunking !== undefined && raw.chunking !== "paragraphs" && raw.chunking !== "fixed") {
    return { ok: false, message: "Nieznany sposób dzielenia tekstu. Wybierz „akapity” albo „stałe kawałki”." };
  }
  return { ok: true, title, content, chunking: (raw.chunking as ChunkMode | undefined) ?? DEFAULT_CHUNK_MODE };
}

// Stałe kawałki: okno FIXED_CHUNK_SIZE znaków przesuwane co (rozmiar − zakładka), więc kolejne kawałki nachodzą na siebie o
// FIXED_CHUNK_OVERLAP znaków. Tniemy po znakach, bez szukania granicy zdania — o to właśnie chodzi w tym trybie.
export function splitFixed(text: string): string[] {
  const clean = text.replace(/\r\n?/g, "\n").trim();
  const step = FIXED_CHUNK_SIZE - FIXED_CHUNK_OVERLAP;
  const pieces: string[] = [];
  for (let start = 0; start < clean.length; start += step) {
    const piece = clean.slice(start, start + FIXED_CHUNK_SIZE).trim();
    if (piece) pieces.push(piece);
    if (start + FIXED_CHUNK_SIZE >= clean.length) break; // reszta tekstu już weszła do tego kawałka
  }
  return pieces;
}

export function splitDocument(text: string, mode: ChunkMode = DEFAULT_CHUNK_MODE): string[] {
  return mode === "fixed" ? splitFixed(text) : splitIntoChunks(text);
}

// Jeden akapit (tekst oddzielony pustą linią) = jeden fragment; krótkich akapitów nie łączymy.
// Akapit dłuższy niż MAX_PARAGRAPH_LENGTH dzielimy na granicy zdania.
export function splitIntoChunks(text: string): string[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .flatMap((paragraph) => (paragraph.length > MAX_PARAGRAPH_LENGTH ? splitLongParagraph(paragraph) : [paragraph]));
}

function splitLongParagraph(paragraph: string): string[] {
  const pieces: string[] = [];
  let current = "";
  const flush = () => {
    if (current) pieces.push(current);
    current = "";
  };
  for (const sentence of paragraph.split(/(?<=[.!?…])\s+/)) {
    if (sentence.length > MAX_PARAGRAPH_LENGTH) {
      // Jedno zdanie dłuższe niż limit (np. brak kropek) — tnie się na spacji, żeby nie rwać słów.
      flush();
      pieces.push(...splitAtSpaces(sentence));
    } else if (current && current.length + 1 + sentence.length > MAX_PARAGRAPH_LENGTH) {
      flush();
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  flush();
  return pieces;
}

function splitAtSpaces(text: string): string[] {
  const pieces: string[] = [];
  let rest = text;
  while (rest.length > MAX_PARAGRAPH_LENGTH) {
    const cut = rest.lastIndexOf(" ", MAX_PARAGRAPH_LENGTH);
    const at = cut > 0 ? cut : MAX_PARAGRAPH_LENGTH;
    pieces.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) pieces.push(rest);
  return pieces;
}

// „1 fragment”, „2 fragmenty”, „5 fragmentów”, „12 fragmentów”, „22 fragmenty”.
export function chunksLabel(count: number): string {
  const lastTwo = count % 100;
  const last = count % 10;
  const form = count === 1 ? "fragment" : last >= 2 && last <= 4 && !(lastTwo >= 12 && lastTwo <= 14) ? "fragmenty" : "fragmentów";
  return `${count} ${form}`;
}

// Funkcja licząca embeddingi (w tej samej kolejności co teksty) — w endpoincie to embedMany z modelu z lib/model.ts.
export type Embedder = (values: string[]) => Promise<number[][]>;

// Ile starych fragmentów bez embeddingu uzupełniamy przy jednym imporcie, i po ile naraz zapisujemy je do bazy.
const BACKFILL_MAX = 500;
const BACKFILL_BATCH = 10;

// Etapy importu — formularz pokazuje je na żywo, a przy błędzie mówi, na którym się zatrzymało i co zrobić.
// Kolejność etapów importu; z niej wynika typ, a potok na stronie bazy wiedzy (lib/import-pipeline.ts) rysuje węzły w tej samej kolejności.
export const IMPORT_STAGES = ["split", "embed", "save"] as const;
export type ImportStage = (typeof IMPORT_STAGES)[number];
export const STAGE_PROGRESS: Record<ImportStage, string> = {
  split: "Dzielę tekst…",
  embed: "Tworzę embeddingi…",
  save: "Zapisuję…",
};
export const STAGE_NAMES: Record<ImportStage, string> = {
  split: "dzielenie tekstu",
  embed: "tworzenie embeddingów",
  save: "zapisywanie w bazie",
};
export const STAGE_HINTS: Record<ImportStage, string> = {
  split: "Co zrobić: wklej tekst jeszcze raz — akapity oddziel pustą linią.",
  embed: "Co zrobić: jeśli błąd się powtarza, sprawdź OPENROUTER_API_KEY i OPENROUTER_EMBEDDING_MODEL (w .env.local i na Vercelu); dokument możesz wkleić ponownie.",
  save: "Co zrobić: sprawdź połączenie z internetem i z bazą (SUPABASE_URL, SUPABASE_SECRET_KEY); dokument możesz wkleić ponownie.",
};

export type SaveOptions = {
  // Dokumenty o tym samym tytule, które nowa wersja zastępuje (zniknąć mają dopiero po udanym zapisie nowej).
  replaceIds?: number[];
  onStage?: (stage: ImportStage) => void;
  chunking?: ChunkMode;
};

const normalizeTitle = (title: string) => title.trim().toLowerCase();
// Ten sam tytuł = ta sama nazwa źródła, bez względu na wielkość liter i spacje na brzegach.
export const sameTitle = (a: string, b: string) => normalizeTitle(a) === normalizeTitle(b);

export type StoredDocument = { id: number; title: string; createdAt: string; chunks: number };

export async function findDocumentsByTitle(
  db: SupabaseClient,
  title: string,
): Promise<{ ok: true; ids: number[] } | { ok: false; message: string }> {
  const { data, error } = await db.from("documents").select("id, title");
  if (error) return { ok: false, message: error.message };
  return { ok: true, ids: (data ?? []).filter((row) => sameTitle(row.title, title)).map((row) => row.id) };
}

// Sama liczba dokumentów (zapytanie `head` — baza nie odsyła wierszy ani nie liczy fragmentów), np. do sekwencji startu.
export async function countDocuments(db: SupabaseClient): Promise<{ ok: true; count: number } | { ok: false; message: string }> {
  const { count, error } = await db.from("documents").select("id", { count: "exact", head: true });
  if (error) return { ok: false, message: error.message };
  return { ok: true, count: count ?? 0 };
}

// Lista do formularza: tytuł (nazwa źródła), data dodania (wersja) i liczba fragmentów. Najnowsze na górze.
export async function listDocuments(
  db: SupabaseClient,
): Promise<{ ok: true; documents: StoredDocument[] } | { ok: false; message: string }> {
  const { data, error } = await db.from("documents").select("id, title, created_at, chunks(count)").order("created_at", { ascending: false });
  if (error) return { ok: false, message: error.message };
  const documents = (data ?? []).map((row: any) => ({
    id: row.id as number,
    title: row.title as string,
    createdAt: row.created_at as string,
    chunks: (row.chunks?.[0]?.count ?? 0) as number,
  }));
  return { ok: true, documents };
}

// Fragmenty znikają razem z dokumentem. Najpierw fragmenty — dokument bez fragmentów jest nieszkodliwy, odwrotnie byłoby sierotą.
export async function deleteDocument(db: SupabaseClient, documentId: number): Promise<{ ok: true } | { ok: false; message: string }> {
  const { error: chunksError } = await db.from("chunks").delete().eq("document_id", documentId);
  if (chunksError) return { ok: false, message: chunksError.message };
  const { error } = await db.from("documents").delete().eq("id", documentId);
  return error ? { ok: false, message: error.message } : { ok: true };
}

// Data dodania do listy: po polsku, w czasie Warszawy (formatuje serwer, żeby serwer i przeglądarka pokazywały to samo).
export function formatAddedAt(iso: string): string {
  return new Intl.DateTimeFormat("pl-PL", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Warsaw" }).format(new Date(iso));
}

const EMBEDDING_FAILURE =
  "Nie udało się utworzyć embeddingów (model nie odpowiedział). Dokument nie został zapisany — spróbuj ponownie za chwilę.";
const SAVE_FAILURE = "Nie udało się zapisać dokumentu w bazie wiedzy. Spróbuj ponownie za chwilę.";
const REPLACE_FAILURE =
  "Nie udało się zastąpić poprzedniej wersji dokumentu. Poprzednia wersja została, a nowa nie została zapisana — spróbuj ponownie za chwilę.";
const BACKFILL_FAILURE =
  "Nie udało się uzupełnić embeddingów starszych fragmentów. Dokument nie został zapisany — spróbuj ponownie za chwilę.";

async function removeDocument(db: SupabaseClient, documentId: number) {
  await db.from("chunks").delete().eq("document_id", documentId);
  await db.from("documents").delete().eq("id", documentId);
}

// Zapis dokumentu: dokument + fragmenty (document_id, chunk_index, content, embedding).
// 1) Embeddingi liczymy PRZED zapisem — gdy model zawiedzie, w bazie nie zostaje nic.
//    Nowe fragmenty jednym wywołaniem; do tego fragmenty już w bazie z pustym embeddingiem (np. z czasów importu bez embeddingów).
// 2) Gdy zapis do bazy się nie uda (także uzupełnianie starych fragmentów), usuwamy nowy dokument — „Zapisano” pojawia się
//    tylko wtedy, gdy niczego nie brakuje. Uzupełnianie jest idempotentne, więc ponowna próba dokończy resztę.
export async function saveDocumentText(
  db: SupabaseClient,
  title: string,
  content: string,
  embed: Embedder,
  { replaceIds = [], onStage, chunking = DEFAULT_CHUNK_MODE }: SaveOptions = {},
): Promise<
  | { ok: true; documentId: number; chunks: number; backfilled: number; replaced: number }
  | { ok: false; message: string; stage: ImportStage }
> {
  onStage?.("split");
  const pieces = splitDocument(content, chunking);
  if (!pieces.length) return { ok: false, message: "Wklej treść dokumentu.", stage: "split" };

  onStage?.("embed");
  let vectors: number[][];
  let pending: { id: number; content: string; document_id?: number }[] = [];
  let pendingVectors: number[][] = [];
  try {
    vectors = await embed(pieces);
    if (vectors.length !== pieces.length) throw new Error("Liczba embeddingów nie zgadza się z liczbą fragmentów.");

    const { data, error } = await db.from("chunks").select("id, content, document_id").is("embedding", null).limit(BACKFILL_MAX);
    if (error) throw new Error(error.message);
    // Fragmenty zastępowanej wersji i tak znikną — nie liczymy dla nich embeddingów.
    pending = (data ?? []).filter((row) => !replaceIds.includes(row.document_id));
    pendingVectors = pending.length ? await embed(pending.map((row) => row.content)) : [];
    if (pendingVectors.length !== pending.length) throw new Error("Liczba embeddingów starszych fragmentów się nie zgadza.");
  } catch (error) {
    console.warn("Embeddingi nie powiodły się:", error instanceof Error ? error.message : error);
    return { ok: false, message: EMBEDDING_FAILURE, stage: "embed" };
  }

  onStage?.("save");
  const { data: created, error: createError } = await db.from("documents").insert({ title }).select("id").single();
  if (createError || !created) {
    console.warn("Zapis dokumentu nie powiódł się:", createError?.message);
    return { ok: false, message: SAVE_FAILURE, stage: "save" };
  }

  const rows = pieces.map((piece, index) => ({
    document_id: created.id,
    chunk_index: index,
    content: piece,
    embedding: vectors[index],
  }));
  const { error: chunksError } = await db.from("chunks").insert(rows);
  if (chunksError) {
    console.warn("Zapis fragmentów nie powiódł się:", chunksError.message);
    await removeDocument(db, created.id);
    return { ok: false, message: SAVE_FAILURE, stage: "save" };
  }

  for (let start = 0; start < pending.length; start += BACKFILL_BATCH) {
    const batch = pending.slice(start, start + BACKFILL_BATCH);
    const results = await Promise.all(
      batch.map((row, i) => db.from("chunks").update({ embedding: pendingVectors[start + i] }).eq("id", row.id)),
    );
    const failed = results.find((result) => result.error);
    if (failed) {
      console.warn("Uzupełnianie embeddingów nie powiodło się:", failed.error?.message);
      await removeDocument(db, created.id);
      return { ok: false, message: BACKFILL_FAILURE, stage: "save" };
    }
  }

  // Zastąpienie poprzedniej wersji dopiero teraz, gdy nowa jest cała: błąd wcześniej zostawia starą nietkniętą.
  if (replaceIds.length) {
    const { error: oldChunksError } = await db.from("chunks").delete().in("document_id", replaceIds);
    if (oldChunksError) {
      console.warn("Usunięcie starej wersji nie powiodło się:", oldChunksError.message);
      await removeDocument(db, created.id);
      return { ok: false, message: REPLACE_FAILURE, stage: "save" };
    }
    const { error: oldDocsError } = await db.from("documents").delete().in("id", replaceIds);
    if (oldDocsError) console.warn("Pusty wpis starej wersji został w bazie:", oldDocsError.message);
  }
  return { ok: true, documentId: created.id, chunks: rows.length, backfilled: pending.length, replaced: replaceIds.length };
}
