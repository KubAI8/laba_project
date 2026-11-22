import type { SupabaseClient } from "@supabase/supabase-js";

// Baza wiedzy (tabele documents i chunks, funkcja match_chunks). Tylko serwer — klient bazy przychodzi z lib/supabase.ts.

export const KNOWLEDGE_DIR = "docs/baza-wiedzy";
export const MAX_QUERY_LENGTH = 300;
export const DEFAULT_MATCH_COUNT = 3;
export const MAX_MATCH_COUNT = 10;

export type KnowledgeChunk = { index: number; content: string };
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
