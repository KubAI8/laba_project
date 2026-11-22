import { embedMany } from "ai";
import { requireSession } from "../../../../lib/session";
import { getSupabase } from "../../../../lib/supabase";
import { getEmbeddingModel } from "../../../../lib/model";
import { saveDocumentText, validateUpload } from "../../../../lib/knowledge";

// Zapis wklejonego dokumentu (tytuł + treść) do bazy wiedzy, razem z embeddingami.
export async function POST(req: Request) {
  // Najpierw sesja — bez niej nie dotykamy bazy ani modelu.
  const denied = await requireSession();
  if (denied) return denied;

  const body = await req.json().catch(() => null);
  const input = validateUpload(body);
  if (input.ok === false) return Response.json({ ok: false, message: input.message }, { status: 400 });

  const db = getSupabase();
  if (!db) {
    return Response.json({ ok: false, message: "Brak połączenia z bazą. Sprawdź konfigurację Supabase i spróbuj ponownie." }, { status: 503 });
  }
  const embedding = getEmbeddingModel();
  if (!embedding) {
    return Response.json(
      { ok: false, message: "Brak konfiguracji modelu embeddingów (OPENROUTER_API_KEY, OPENROUTER_EMBEDDING_MODEL). Dokument nie został zapisany." },
      { status: 503 },
    );
  }

  const saved = await saveDocumentText(db, input.title, input.content, async (values) => {
    const { embeddings } = await embedMany({ model: embedding.model, values });
    return embeddings;
  });
  if (saved.ok === false) return Response.json({ ok: false, message: saved.message }, { status: 502 });
  return Response.json({ ok: true, title: input.title, chunks: saved.chunks, backfilled: saved.backfilled });
}
