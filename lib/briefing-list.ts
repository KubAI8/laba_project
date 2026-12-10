import type { SupabaseClient } from "@supabase/supabase-js";

export const BRIEFINGS_SHOWN = 20;

export type StoredBriefing = { id: number; created_at: string; status: string; trigger_type: string; content: string };

// Raporty są wspólne dla zalogowanych. Klient z kluczem secret — wołający najpierw sprawdza, że ktoś jest zalogowany.
export async function listBriefings(db: SupabaseClient): Promise<StoredBriefing[]> {
  const { data, error } = await db
    .from("briefings")
    .select("id, created_at, status, trigger_type, content")
    .order("created_at", { ascending: false })
    .limit(BRIEFINGS_SHOWN);
  if (error) throw error;
  return data as StoredBriefing[];
}

// Treść dzielona na zwykły tekst i adresy https (parzyste indeksy to tekst, nieparzyste to adresy).
// Strona renderuje to jako tekst i linki — nigdy jako HTML, bo tytuły i zdarzenia pochodzą z zewnątrz.
export const splitLinks = (text: string): string[] => text.split(/(https:\/\/[^\s<>"]+)/);
