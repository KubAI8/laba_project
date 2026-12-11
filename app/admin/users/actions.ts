"use server";

import { revalidatePath } from "next/cache";
import { changeBlock, type BlockResult } from "../../../lib/admin-users";
import { getAdminUser } from "../../../lib/admin-guard";
import { recordEvent } from "../../../lib/auth/security-log";
import { getSupabase } from "../../../lib/supabase";

// Akcje serwera są dostępne także przez zwykłe żądanie POST, nie tylko z przycisku, więc KAŻDA z nich sprawdza administratora od zera.
// Identyfikator konta (accountId) przychodzi z przeglądarki, więc jest traktowany jak dane z zewnątrz (changeBlock sprawdza go i pobiera konto z Auth).
export async function setBlocked(accountId: string, block: boolean): Promise<BlockResult> {
  const admin = await getAdminUser();
  if (!admin) {
    await recordEvent("brak dostępu", "próba zmiany blokady konta bez uprawnień administratora");
    return { ok: false, message: "Brak dostępu." };
  }
  const result = await changeBlock(getSupabase(), admin, accountId, block);
  revalidatePath("/admin/users");
  return result;
}
