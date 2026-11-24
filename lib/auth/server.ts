import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getAuthEnv } from "./config";

// Klient dla serwera (strony, endpointy). Nowy na każde żądanie — nigdy współdzielony.
// Wzorzec z oficjalnego przykładu Supabase dla Next.js; zmieniono tylko obsługę braku zmiennych (null zamiast wyjątku).
export async function createClient() {
  // cookies() ZAWSZE jako pierwsze, także gdy brakuje konfiguracji: dzięki temu każda strona używająca tego klienta
  // jest renderowana dynamicznie, a nie raz przy buildzie (statyczna kopia przekierowania na /login dla wszystkich).
  const cookieStore = await cookies();
  const env = getAuthEnv();
  if (!env) return null;

  return createServerClient(env.url, env.key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Wywołane z komponentu serwerowego, który nie może ustawiać ciasteczek.
          // Odświeżaniem sesji zajmuje się proxy.ts.
        }
      },
    },
  });
}
