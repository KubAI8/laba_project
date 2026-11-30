import { requireSession } from "../../../lib/auth/user";
import { getUserDb } from "../../../lib/auth/user-db";
import { listConversations } from "../../../lib/conversations";
import { toSidebarItems } from "../../../lib/sidebar";

// Lista ostatnich rozmów dla paska bocznego czatu (tytuł, data, liczba wiadomości). Strona /history ma pełną listę i zarządzanie.
export async function GET() {
  // Najpierw sesja — bez niej nie dotykamy bazy.
  const denied = await requireSession();
  if (denied) return denied;

  const db = await getUserDb();
  if (!db) return Response.json({ ok: false, message: "Brak połączenia z bazą." }, { status: 503 });

  try {
    const conversations = toSidebarItems(await listConversations(db));
    return Response.json({ ok: true, conversations }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.warn("Nie udało się wczytać listy rozmów dla paska bocznego:", error);
    return Response.json({ ok: false, message: "Nie udało się wczytać historii." }, { status: 502 });
  }
}
