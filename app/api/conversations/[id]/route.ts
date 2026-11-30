import { requireSession } from "../../../../lib/auth/user";
import { getUserDb } from "../../../../lib/auth/user-db";
import {
  RENAME_MAX,
  deleteConversation,
  isConversationId,
  loadConversationView,
  normalizeTitle,
  renameConversation,
} from "../../../../lib/conversations";

// PATCH (zmiana nazwy) i DELETE (usunięcie z wiadomościami) mają ten sam początek: sesja, poprawne id, baza.
async function guard(params: Promise<{ id: string }>) {
  const denied = await requireSession();
  if (denied) return { response: denied };
  const { id } = await params;
  if (!isConversationId(id)) {
    return { response: Response.json({ ok: false, message: "Niepoprawny identyfikator rozmowy." }, { status: 400 }) };
  }
  const supabase = await getUserDb();
  if (!supabase) return { response: Response.json({ ok: false, message: "Brak połączenia z bazą." }, { status: 503 }) };
  return { id, supabase };
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const checked = await guard(params);
  if (checked.response) return checked.response;

  const body = await req.json().catch(() => null);
  const title = normalizeTitle(body?.title);
  if (!title) {
    return Response.json({ ok: false, message: `Nazwa musi mieć od 1 do ${RENAME_MAX} znaków.` }, { status: 400 });
  }
  try {
    await renameConversation(checked.supabase, checked.id, title);
    return Response.json({ ok: true, title });
  } catch (error) {
    console.error("Nie udało się zmienić nazwy rozmowy:", error);
    return Response.json({ ok: false, message: "Nie udało się zmienić nazwy." }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const checked = await guard(params);
  if (checked.response) return checked.response;

  try {
    const result = await deleteConversation(checked.supabase, checked.id);
    if (result === "busy") {
      return Response.json(
        { ok: false, message: "Agent jeszcze odpowiada w tej rozmowie. Poczekaj na koniec albo kliknij Stop, a potem usuń." },
        { status: 409 },
      );
    }
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Nie udało się usunąć rozmowy:", error);
    return Response.json({ ok: false, message: "Nie udało się usunąć rozmowy." }, { status: 500 });
  }
}

// Stan rozmowy dla czatu, który czeka na odpowiedź agenta pracującego w tle.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireSession();
  if (denied) return denied;

  const { id } = await params;
  if (!isConversationId(id)) return Response.json({ ok: false, message: "Niepoprawny identyfikator rozmowy." }, { status: 400 });
  const supabase = await getUserDb();
  if (!supabase) return Response.json({ ok: false, message: "Brak połączenia z bazą." }, { status: 503 });

  try {
    return Response.json({ ok: true, ...(await loadConversationView(supabase, id)) });
  } catch (error) {
    console.error("Nie udało się wczytać rozmowy:", error);
    return Response.json({ ok: false, message: "Nie udało się wczytać rozmowy." }, { status: 500 });
  }
}
