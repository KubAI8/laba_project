import { createBrowserClient } from "@supabase/ssr";

// Klient dla przeglądarki (formularz logowania, wylogowanie, e-mail w nagłówku).
// Wzorzec z oficjalnego przykładu Supabase dla Next.js. createBrowserClient sam trzyma jedną instancję.
// Klucz „publishable” jest jawny z założenia — o dostępie do danych decyduje serwer, nie ten klucz.
// Jedno miejsce, które w przeglądarce przechodzi na /login, i to tylko raz. Przycisk „Wyloguj” i strażnik zdarzenia
// SIGNED_OUT (app/auth-watcher.tsx) odpalają się niemal jednocześnie; dwie nawigacje naraz przerywają się nawzajem.
// replace (a nie assign) usuwa chronioną stronę z listy „Wstecz”.
let leavingToLogin = false;
export function goToLogin() {
  if (leavingToLogin) return;
  leavingToLogin = true;
  window.location.replace("/login");
}

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
