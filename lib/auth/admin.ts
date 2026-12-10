import { isAdminEmail } from "../admin-emails";
import { recordEvent } from "./security-log";
import { getUser } from "./user";

export const NO_ADMIN_MESSAGE = "Brak dostępu. Dokumenty w bazie wiedzy może zmieniać tylko administrator.";

// Druga bramka po requireSession: 403, gdy zalogowana osoba nie jest administratorem. E-mail pochodzi ze zweryfikowanej sesji.
export async function requireAdmin(): Promise<Response | null> {
  if (isAdminEmail((await getUser())?.email)) return null;
  await recordEvent("brak dostępu", "próba zmiany bazy wiedzy");
  return Response.json({ ok: false, error: NO_ADMIN_MESSAGE, message: NO_ADMIN_MESSAGE }, { status: 403 });
}
