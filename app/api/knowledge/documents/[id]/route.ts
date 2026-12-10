import { requireSession } from "../../../../../lib/auth/user";
import { requireAdmin } from "../../../../../lib/auth/admin";
import { getSupabase } from "../../../../../lib/supabase";
import { deleteDocument } from "../../../../../lib/knowledge";

// Usunięcie dokumentu z bazy wiedzy razem z jego fragmentami.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  // Najpierw sesja — bez niej nie dotykamy bazy.
  const denied = await requireSession();
  if (denied) return denied;
  const forbidden = await requireAdmin();
  if (forbidden) return forbidden;

  const { id } = await params;
  const documentId = /^[1-9]\d{0,15}$/.test(id) ? Number(id) : null;
  if (documentId === null) return Response.json({ ok: false, message: "Niepoprawny identyfikator dokumentu." }, { status: 400 });

  const db = getSupabase();
  if (!db) return Response.json({ ok: false, message: "Brak połączenia z bazą." }, { status: 503 });

  const deleted = await deleteDocument(db, documentId);
  if (deleted.ok === false) {
    console.warn("Usunięcie dokumentu nie powiodło się:", deleted.message);
    return Response.json({ ok: false, message: "Nie udało się usunąć dokumentu. Spróbuj ponownie." }, { status: 502 });
  }
  return Response.json({ ok: true });
}
