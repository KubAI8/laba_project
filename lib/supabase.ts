import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Połączenie z kluczem SUPABASE_SECRET_KEY (pełny dostęp, omija RLS). Służy wyłącznie danym wspólnym:
// bazie wiedzy, tabeli briefings i licznikowi api_usage. Rozmów, wiadomości i profili nim nie czytamy — od tego jest lib/auth/user-db.ts.
// Tylko serwer: importują go endpointy, strony serwerowe i pliki z lib/ — nigdy komponenty z "use client".
let client: SupabaseClient | null = null;

// Brak konfiguracji = brak bazy (null), a nie błąd — czat działa dalej, tylko bez pamięci.
export function getSupabase(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  client ??= createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: fetchWithTimeout },
  });
  return client;
}

// Gdy baza jest nieosiągalna (brak internetu, DNS), domyślny limit połączenia to 10 s na zapytanie i strona wisi pół minuty.
// Krótszy limit pozwala szybko pokazać komunikat i działać dalej bez pamięci.
const REQUEST_TIMEOUT_MS = 8000;
// Eksportowane także dla klienta zalogowanej osoby (lib/auth/user.ts): ten sam krótki limit połączenia.
export function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
}
