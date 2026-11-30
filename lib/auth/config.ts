// Brak konfiguracji = brak dostępu. Nigdy nie wyłączamy ochrony po cichu.
export function getAuthEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return { url, key };
}
