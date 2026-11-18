import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Jedyne miejsce, które łączy się z bazą. Tylko serwer: klucz SUPABASE_SECRET_KEY ma pełny dostęp,
// więc ten plik importują wyłącznie endpointy i pliki z lib/ używane przez endpointy — nigdy komponenty z "use client".
let client: SupabaseClient | null = null;

// Brak konfiguracji = brak bazy (null), a nie błąd — czat działa dalej, tylko bez pamięci.
export function getSupabase(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  client ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}
