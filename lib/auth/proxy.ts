import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getAuthEnv } from "./config";

// Odświeżanie sesji i przekierowanie niezalogowanych na /login. Wzorzec z oficjalnego przykładu Supabase
// (lib/supabase/proxy.ts), z trzema zmianami dla tego projektu:
//  - /api/* nie jest przekierowywane: endpointy same zwracają 401 (JSON), a nie stronę HTML;
//  - brak zmiennych środowiskowych = brak dostępu (przekierowanie na /login), a nie wyjątek;
//  - przekierowanie niesie odświeżone ciasteczka (inaczej sesja rozjechałaby się z przeglądarką).
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const env = getAuthEnv();
  let signedIn = false;

  if (env) {
    const supabase = createServerClient(env.url, env.key, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => supabaseResponse.cookies.set(name, value, options));
          Object.entries(headers).forEach(([key, value]) => supabaseResponse.headers.set(key, value));
        },
      },
    });

    // Bez kodu między createServerClient a getClaims — inaczej użytkownicy bywają losowo wylogowywani.
    try {
      const { data } = await supabase.auth.getClaims();
      signedIn = Boolean(data?.claims?.sub);
    } catch {
      signedIn = false;
    }
  }

  const path = request.nextUrl.pathname;
  const isApi = path === "/api" || path.startsWith("/api/");
  const isLogin = path === "/login" || path.startsWith("/login/");

  if (!signedIn && !isApi && !isLogin) {
    const redirect = NextResponse.redirect(new URL("/login", request.url));
    supabaseResponse.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }

  return supabaseResponse;
}
