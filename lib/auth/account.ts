import { createClient } from "./server";
import { accountInfo, type AccountInfo } from "./display";

// Dane konta zalogowanej osoby do strony profilu (sposoby logowania, czy ma hasło, avatar). getUser() pyta serwer Supabase,
// więc dane są aktualne i zweryfikowane (nie z samego ciasteczka). Wołać po sprawdzeniu sesji; błąd albo brak sesji = null.
export async function getAccountInfo(): Promise<AccountInfo | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error) return null;
    return accountInfo(data.user);
  } catch {
    return null;
  }
}
