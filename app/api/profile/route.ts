import { requireSession } from "../../../lib/auth/user";
import { getUserDb } from "../../../lib/auth/user-db";
import { clearProfile, removeProfileEntry, saveProfile } from "../../../lib/profile";

// Strona /profile: poprawianie i usuwanie pozycji profilu. Każde żądanie zaczyna się od sprawdzenia sesji.
async function guard() {
  const denied = await requireSession();
  if (denied) return { response: denied };
  const supabase = await getUserDb();
  if (!supabase) return { response: Response.json({ ok: false, message: "Brak połączenia z bazą." }, { status: 503 }) };
  return { supabase };
}

const failure = (message: string, status = 500) => Response.json({ ok: false, message }, { status });

// PATCH { imie } zmienia imię (ten sam wiersz, jedna wersja), PATCH { klucz, wartosc } poprawia jeden fakt.
// Te same reguły co przy zapisie przez agenta: dane wrażliwe są odrzucane również tutaj.
export async function PATCH(req: Request) {
  const checked = await guard();
  if (checked.response) return checked.response;

  const body = await req.json().catch(() => null);
  const update =
    typeof body?.imie === "string"
      ? { imie: body.imie }
      : typeof body?.klucz === "string" && typeof body?.wartosc === "string"
        ? { fakty: { [body.klucz]: body.wartosc } }
        : null;
  if (!update) return failure("Podaj imię albo nazwę faktu i jego wartość.", 400);

  try {
    const result = await saveProfile(checked.supabase, update);
    if (result.odrzucone.length > 0 && !result.imie && Object.keys(result.zapisano).length === 0) {
      return failure(`Nie zapisano: ${result.odrzucone[0].powod}.`, 400);
    }
    return Response.json({ ok: true });
  } catch (error) {
    console.warn("Nie udało się zapisać profilu:", error);
    return failure("Nie udało się zapisać profilu. Spróbuj ponownie.");
  }
}

// DELETE ?pole=imie, ?klucz=<nazwa faktu> albo ?wszystko=1.
export async function DELETE(req: Request) {
  const checked = await guard();
  if (checked.response) return checked.response;

  const params = new URL(req.url).searchParams;
  try {
    if (params.get("wszystko") === "1") {
      await clearProfile(checked.supabase);
    } else if (params.get("pole") === "imie") {
      await removeProfileEntry(checked.supabase, { imie: true });
    } else if (params.get("klucz")) {
      await removeProfileEntry(checked.supabase, { klucz: params.get("klucz")! });
    } else {
      return failure("Wskaż, co usunąć: pole=imie, klucz=… albo wszystko=1.", 400);
    }
    return Response.json({ ok: true });
  } catch (error) {
    console.warn("Nie udało się usunąć z profilu:", error);
    return failure("Nie udało się usunąć z profilu. Spróbuj ponownie.");
  }
}
