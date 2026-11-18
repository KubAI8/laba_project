import { requireSession } from "../../../../lib/session";
import { isConversationId, loadConversationView } from "../../../../lib/conversations";
import { getSupabase } from "../../../../lib/supabase";

// Stan rozmowy dla czatu, który czeka na odpowiedź agenta pracującego w tle.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireSession();
  if (denied) return denied;

  const { id } = await params;
  if (!isConversationId(id)) return Response.json({ ok: false, message: "Niepoprawny identyfikator rozmowy." }, { status: 400 });
  const supabase = getSupabase();
  if (!supabase) return Response.json({ ok: false, message: "Brak połączenia z bazą." }, { status: 503 });

  try {
    return Response.json({ ok: true, ...(await loadConversationView(supabase, id)) });
  } catch (error) {
    console.error("Nie udało się wczytać rozmowy:", error);
    return Response.json({ ok: false, message: "Nie udało się wczytać rozmowy." }, { status: 500 });
  }
}
