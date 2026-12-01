import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { requireSession } from "../../../../lib/auth/user";
import { createClient } from "../../../../lib/auth/server";
import { getAuthEnv } from "../../../../lib/auth/config";
import { accountInfo } from "../../../../lib/auth/display";
import { MIN_PASSWORD_LENGTH, authErrorMessage } from "../../../../lib/auth/errors";

// Hasło do logowania e-mailem: USTAWIENIE (konto tylko z Google nie ma hasła) albo ZMIANA (konto ma już hasło — wtedy wymagamy obecnego).
// Najpierw sesja (bez niej 401), potem walidacja. Czyje hasło zmieniamy, wynika wyłącznie z sesji — przeglądarka tego nie podaje.
// Obecne hasło sprawdza Supabase osobnym klientem bez ciasteczek (nie rusza sesji w przeglądarce). Hasło do konta Google się nie zmienia.
const MAX_PASSWORD_LENGTH = 72; // tyle znaków bierze pod uwagę bcrypt, którego używa Supabase

const failure = (message: string, status = 400) => Response.json({ ok: false, message }, { status });

export async function POST(req: Request) {
  const denied = await requireSession();
  if (denied) return denied;

  const body = await req.json().catch(() => null);
  const obecne = typeof body?.obecne === "string" ? body.obecne : "";
  const haslo = typeof body?.haslo === "string" ? body.haslo : "";
  const powtorz = typeof body?.powtorz === "string" ? body.powtorz : "";
  if (haslo.length < MIN_PASSWORD_LENGTH) return failure(`Hasło jest za krótkie. Użyj co najmniej ${MIN_PASSWORD_LENGTH} znaków.`);
  if (haslo.length > MAX_PASSWORD_LENGTH) return failure(`Hasło jest za długie. Użyj najwyżej ${MAX_PASSWORD_LENGTH} znaków.`);
  if (haslo !== powtorz) return failure("Hasła się różnią. Wpisz to samo hasło dwa razy.");

  const supabase = await createClient();
  const env = getAuthEnv();
  if (!supabase || !env) return failure("Brak konfiguracji logowania na serwerze.", 503);
  try {
    // Aktualne dane konta z serwera Supabase (nie z ciasteczka): czy ma już hasło i na jaki adres.
    const { data: current, error: userError } = await supabase.auth.getUser();
    const account = accountInfo(current?.user);
    if (userError || !account) return failure("Brak dostępu. Zaloguj się ponownie.", 401);

    if (account.hasPassword) {
      if (!obecne) return failure("Podaj obecne hasło.");
      if (!account.email) return failure("Konto nie ma adresu e-mail, więc nie da się sprawdzić hasła.");
      const verifier = createSupabaseClient(env.url, env.key, { auth: { persistSession: false, autoRefreshToken: false } });
      const { error: wrong } = await verifier.auth.signInWithPassword({ email: account.email, password: obecne });
      if (wrong) return failure(wrong.code === "invalid_credentials" ? "Obecne hasło jest nieprawidłowe." : authErrorMessage(wrong));
    }

    // password_set: znacznik dla strony profilu (konto Google z ustawionym hasłem pokazuje już „Zmień hasło”).
    const { error } = await supabase.auth.updateUser({ password: haslo, data: { password_set: true } });
    if (error) return failure(authErrorMessage(error));
  } catch {
    return failure("Brak połączenia z serwerem logowania. Spróbuj ponownie.", 502);
  }
  return Response.json({ ok: true });
}
