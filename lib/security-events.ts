// Dziennik blokad (tabela security_events). RLS bez polityk, więc zapis i odczyt tylko kluczem secret.
// Zapisujemy KTO i DLACZEGO — nigdy treści rozmów, odrzuconych wiadomości ani dokumentów.
import type { SupabaseClient } from "@supabase/supabase-js";

export type EventKind =
  | "odrzucone wejście"
  | "odrzucony dokument"
  | "zatrzymana odpowiedź"
  | "limit godzinowy"
  | "limit dzienny"
  | "brak dostępu"
  | "zablokowane konto"
  | "konto zablokowane"
  | "konto odblokowane";

export const LIMIT_KINDS: EventKind[] = ["limit godzinowy", "limit dzienny"];
// Zdarzenia, które powtarzają się seriami (wiele zapytań naraz): zapisujemy najwyżej jedno na 10 minut na osobę i rodzaj.
// Próba zablokowanego konta jest tu, ale nie w LIMIT_KINDS — alerty limitów w panelu bezpieczeństwa dotyczą tylko limitów.
const REPEAT_KINDS: EventKind[] = [...LIMIT_KINDS, "zablokowane konto"];
// „Zablokowane próby” w tabeli użytkowników: to, co system odrzucił. Ręczna blokada i odblokowanie konta (wpisy administratora) nie wchodzą.
export const BLOCKED_ATTEMPT_KINDS: EventKind[] = [
  "odrzucone wejście",
  "odrzucony dokument",
  "zatrzymana odpowiedź",
  "limit godzinowy",
  "limit dzienny",
  "brak dostępu",
  "zablokowane konto",
];
const LIMIT_REPEAT_MS = 10 * 60 * 1000;

// Przekroczenia limitów zapisywane właśnie teraz — żeby seria zapytań naraz nie dała serii wpisów.
const writing = new Set<string>();

// Nieudany zapis niczego nie psuje: blokada działa niezależnie od dziennika.
export async function logSecurityEvent(
  db: SupabaseClient | null,
  caller: { id: string; email: string | null } | null,
  kind: EventKind,
  reason: string,
  now: number = Date.now(),
): Promise<void> {
  if (!db) return;
  const isLimit = REPEAT_KINDS.includes(kind);
  const key = `${caller?.id}:${kind}`;
  if (isLimit) {
    if (writing.has(key)) return;
    writing.add(key);
  }
  try {
    if (isLimit && caller) {
      const recent = await db
        .from("security_events")
        .select("id")
        .eq("user_id", caller.id)
        .eq("kind", kind)
        .gte("created_at", new Date(now - LIMIT_REPEAT_MS).toISOString())
        .limit(1);
      if (recent.error) throw recent.error;
      if (recent.data?.length) return;
    }
    const { error } = await db
      .from("security_events")
      .insert({ user_id: caller?.id ?? null, user_email: caller?.email ?? null, kind, reason });
    if (error) throw error;
  } catch (error) {
    console.warn("Nie udało się zapisać zdarzenia bezpieczeństwa:", error);
  } finally {
    if (isLimit) writing.delete(key);
  }
}
