import { requireSession } from "../../../../lib/session";
import { getSupabase } from "../../../../lib/supabase";
import { saveDocumentText, validateUpload } from "../../../../lib/knowledge";

// Zapis wklejonego dokumentu (tytuł + treść) do bazy wiedzy — bez embeddingów.
export async function POST(req: Request) {
  // Najpierw sesja — bez niej nie dotykamy bazy.
  const denied = await requireSession();
  if (denied) return denied;

  const body = await req.json().catch(() => null);
  const input = validateUpload(body);
  if (input.ok === false) return Response.json({ ok: false, message: input.message }, { status: 400 });

  const db = getSupabase();
  if (!db) {
    return Response.json({ ok: false, message: "Brak połączenia z bazą. Sprawdź konfigurację Supabase i spróbuj ponownie." }, { status: 503 });
  }

  const saved = await saveDocumentText(db, input.title, input.content);
  if (saved.ok === false) return Response.json({ ok: false, message: saved.message }, { status: 502 });
  return Response.json({ ok: true, title: input.title, chunks: saved.chunks });
}
