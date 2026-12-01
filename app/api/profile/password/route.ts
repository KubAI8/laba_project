import { requireSession } from "../../../../lib/auth/user";
import { createClient } from "../../../../lib/auth/server";
import { MIN_PASSWORD_LENGTH, authErrorMessage } from "../../../../lib/auth/errors";

// Hasło do logowania e-mailem — także dla kont założonych przez Google (te nie mają hasła, dopóki ktoś go nie ustawi).
// Najpierw sesja (bez niej 401), potem walidacja, a hasło zmienia Supabase dla osoby z tej sesji (updateUser na kliencie z ciasteczek).
// Nigdy nie przyjmujemy z przeglądarki, CZYJE hasło zmienić: to wynika wyłącznie z sesji.
// Hasło do konta Google się nie zmienia — to osobne hasło do tej aplikacji.
const MAX_PASSWORD_LENGTH = 72; // tyle znaków bierze pod uwagę bcrypt, którego używa Supabase

const failure = (message: string, status = 400) => Response.json({ ok: false, message }, { status });

export async function POST(req: Request) {
  const denied = await requireSession();
  if (denied) return denied;

  const body = await req.json().catch(() => null);
  const haslo = typeof body?.haslo === "string" ? body.haslo : "";
  const powtorz = typeof body?.powtorz === "string" ? body.powtorz : "";
  if (haslo.length < MIN_PASSWORD_LENGTH) return failure(`Hasło jest za krótkie. Użyj co najmniej ${MIN_PASSWORD_LENGTH} znaków.`);
  if (haslo.length > MAX_PASSWORD_LENGTH) return failure(`Hasło jest za długie. Użyj najwyżej ${MAX_PASSWORD_LENGTH} znaków.`);
  if (haslo !== powtorz) return failure("Hasła się różnią. Wpisz to samo hasło dwa razy.");

  const supabase = await createClient();
  if (!supabase) return failure("Brak konfiguracji logowania na serwerze.", 503);
  try {
    const { error } = await supabase.auth.updateUser({ password: haslo });
    if (error) return failure(authErrorMessage(error));
  } catch {
    return failure("Brak połączenia z serwerem logowania. Spróbuj ponownie.", 502);
  }
  return Response.json({ ok: true });
}
