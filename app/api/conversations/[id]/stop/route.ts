import { requireSession } from "../../../../../lib/auth/user";
import { getUserDb } from "../../../../../lib/auth/user-db";
import { isConversationId } from "../../../../../lib/conversations";
import { requestStop } from "../../../../../lib/conversation-runs";

// Stop dla agenta pracującego w tle. Trwająca odpowiedź sprawdza ten znacznik w bazie co ułamek sekundy i się zatrzymuje,
// a to, co zdążyła napisać, zostaje zapisane.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireSession();
  if (denied) return denied;

  const { id } = await params;
  if (!isConversationId(id)) return Response.json({ ok: false, message: "Niepoprawny identyfikator rozmowy." }, { status: 400 });
  const supabase = await getUserDb();
  if (!supabase) return Response.json({ ok: false, message: "Brak połączenia z bazą." }, { status: 503 });

  try {
    return Response.json({ ok: true, stopped: await requestStop(supabase, id) });
  } catch (error) {
    console.error("Nie udało się zatrzymać pracy:", error);
    return Response.json({ ok: false, message: "Nie udało się zatrzymać pracy." }, { status: 500 });
  }
}
