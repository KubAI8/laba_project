// Blokowanie i odblokowywanie kont przez administratora. Używa blokady wbudowanej w Supabase Auth (banned_until, ban_duration) i działa
// wyłącznie na serwerze kluczem secret. Wołać dopiero po sprawdzeniu, że to administrator (lib/admin-guard.ts).
// Zasady: nie zablokujesz siebie ani żadnego adresu z ADMIN_EMAILS; identyfikator z przeglądarki jest sprawdzany (UUID) i konto
// pobierane z Auth po nim, a e-mail do decyzji bierzemy z bazy, nie z formularza; każda zmiana trafia do security_events.
import type { SupabaseClient } from "@supabase/supabase-js";
import { isAdminEmail } from "./admin-emails.ts";
import { isBlockedNow } from "./admin-stats.ts";

// Blokada „na zawsze” w rozumieniu Supabase: około 100 lat. Odblokowanie to ban_duration "none".
export const BAN_DURATION = "876000h";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type BlockResult = { ok: boolean; message: string };
type Admin = { id: string; email: string | null };

export async function changeBlock(
  db: SupabaseClient | null,
  admin: Admin,
  userId: unknown,
  block: unknown,
  now: number = Date.now(),
  adminEmails: string | undefined = process.env.ADMIN_EMAILS,
): Promise<BlockResult> {
  if (typeof userId !== "string" || !UUID.test(userId) || typeof block !== "boolean") return { ok: false, message: "Nieprawidłowe polecenie." };
  if (!db) return { ok: false, message: "Brak połączenia z bazą. Spróbuj za chwilę." };

  const found = await db.auth.admin.getUserById(userId);
  const target = found.data?.user;
  if (found.error || !target) return { ok: false, message: "Nie znaleziono takiego konta." };
  if (target.id === admin.id || isAdminEmail(target.email, adminEmails)) {
    return { ok: false, message: "Konta administratora nie można zablokować." };
  }
  const label = target.email ?? "(brak adresu)";
  if (isBlockedNow(target.banned_until, now) === block) {
    return { ok: true, message: block ? `Konto ${label} jest już zablokowane.` : `Konto ${label} nie było zablokowane.` };
  }

  const changed = await db.auth.admin.updateUserById(target.id, { ban_duration: block ? BAN_DURATION : "none" });
  if (changed.error) return { ok: false, message: "Nie udało się zmienić stanu konta." };

  // Każda zmiana ma ślad: kto (administrator), kogo (konto w treści) i kiedy (created_at). Gdy zapisu nie da się zrobić,
  // cofamy zmianę, żeby nie było blokady bez wpisu w dzienniku.
  const logged = await db.from("security_events").insert({
    user_id: admin.id,
    user_email: admin.email,
    kind: block ? "konto zablokowane" : "konto odblokowane",
    reason: `${block ? "zablokowano" : "odblokowano"} konto ${label} (id ${target.id})`,
  });
  if (logged.error) {
    await db.auth.admin.updateUserById(target.id, { ban_duration: block ? "none" : BAN_DURATION });
    return { ok: false, message: "Nie udało się zapisać zdarzenia w dzienniku, więc zmiany nie wprowadzono." };
  }
  return { ok: true, message: block ? `Zablokowano konto ${label}.` : `Odblokowano konto ${label}.` };
}
