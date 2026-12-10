import { logSecurityEvent, type EventKind } from "../security-events";
import { getSupabase } from "../supabase";
import { getUser } from "./user";

// Wpis do dziennika dla zalogowanej osoby (ze zweryfikowanej sesji). Do użycia w trakcie obsługi żądania.
export async function recordEvent(kind: EventKind, reason: string): Promise<void> {
  await logSecurityEvent(getSupabase(), await getUser(), kind, reason);
}
