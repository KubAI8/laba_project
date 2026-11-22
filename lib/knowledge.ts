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

export function validateUpload(input: unknown): { ok: true; title: string; content: string } | { ok: false; message: string } {
  const raw = input && typeof input === "object" ? (input as { title?: unknown; content?: unknown }) : {};
  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  const content = typeof raw.content === "string" ? raw.content.trim() : "";
  if (!title) return { ok: false, message: "Podaj tytuł dokumentu." };
  if (title.length > MAX_TITLE_LENGTH) return { ok: false, message: `Tytuł jest za długi: najwyżej ${MAX_TITLE_LENGTH} znaków.` };
  if (!content) return { ok: false, message: "Wklej treść dokumentu." };
  if (content.length > MAX_CONTENT_LENGTH) {
    return { ok: false, message: `Treść jest za długa: najwyżej ${MAX_CONTENT_LENGTH.toLocaleString("pl-PL")} znaków.` };
  }
  return { ok: true, title, content };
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

// Zapis bez embeddingów: dokument + fragmenty (document_id, chunk_index, content). Kolumna embedding zostaje pusta.
// Gdy zapis fragmentów się nie uda, usuwamy dokument — w bazie nie zostaje „pusty” dokument bez fragmentów.
export async function saveDocumentText(
  db: SupabaseClient,
  title: string,
  content: string,
): Promise<{ ok: true; documentId: number; chunks: number } | { ok: false; message: string }> {
  const failure = { ok: false as const, message: "Nie udało się zapisać dokumentu w bazie wiedzy. Spróbuj ponownie za chwilę." };
  const pieces = splitIntoChunks(content);
  if (!pieces.length) return { ok: false, message: "Wklej treść dokumentu." };

  const { data: created, error: createError } = await db.from("documents").insert({ title }).select("id").single();
  if (createError || !created) {
    console.warn("Zapis dokumentu nie powiódł się:", createError?.message);
    return failure;
  }

  const rows = pieces.map((piece, index) => ({ document_id: created.id, chunk_index: index, content: piece }));
  const { error: chunksError } = await db.from("chunks").insert(rows);
  if (chunksError) {
    console.warn("Zapis fragmentów nie powiódł się:", chunksError.message);
    await db.from("chunks").delete().eq("document_id", created.id);
    await db.from("documents").delete().eq("id", created.id);
    return failure;
  }
  return { ok: true, documentId: created.id, chunks: rows.length };
}
