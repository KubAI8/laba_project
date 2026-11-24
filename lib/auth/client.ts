import { createBrowserClient } from "@supabase/ssr";

// Klient dla przeglądarki (formularz logowania, wylogowanie, e-mail w nagłówku).
// Wzorzec z oficjalnego przykładu Supabase dla Next.js. createBrowserClient sam trzyma jedną instancję.
// Klucz „publishable” jest jawny z założenia — o dostępie do danych decyduje serwer, nie ten klucz.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
