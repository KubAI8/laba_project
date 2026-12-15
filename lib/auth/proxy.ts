import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getAuthEnv } from "./config";
import { safeNextPath } from "./redirect";

// Odświeżanie sesji i przekierowanie niezalogowanych na /login. Wzorzec z oficjalnego przykładu Supabase
// (lib/supabase/proxy.ts), z trzema zmianami dla tego projektu:
//  - /api/* nie jest przekierowywane: endpointy same zwracają 401 (JSON), a nie stronę HTML;
//  - brak zmiennych środowiskowych = brak dostępu (przekierowanie na /login), a nie wyjątek;
//  - przekierowanie niesie odświeżone ciasteczka (inaczej sesja rozjechałaby się z przeglądarką).
const BRAND_FILES = /^\/(?:icon\/(?:karta|192|512)|apple-icon|opengraph-image|twitter-image|manifest\.webmanifest|robots\.txt|sitemap\.xml|llms\.txt|\.well-known\/ard\.json)$/;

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
  // Logowanie przez Google (/auth/google, /auth/callback) dzieje się, zanim jest sesja: przekierowanie na /login przerwałoby wymianę kodu.
  const isAuthFlow = path === "/auth" || path.startsWith("/auth/");
  // Strona powitalna: tylko dokładnie „/”. O tym, czy pokazać ją, czy czat, decyduje serwer w app/page.tsx (getUser), nie proxy.
  const isLanding = path === "/";
  // Rolka (app/rolka): publiczna animacja z treści strony powitalnej, bez danych. Tylko dokładnie „/rolka”, bez prefiksu.
  const isReel = path === "/rolka";
  // Pliki marki i opis dla robotów (robots.txt, sitemap.xml, llms.txt, ard.json; lib/discovery.ts) generowane przez Next: ikona (/icon/karta, /icon/192, /icon/512, /apple-icon), obraz podglądu linku i manifest. Muszą być
  // dostępne bez logowania (przeglądarka na ekranie logowania, roboty Messengera, Slacka itd. nie mają sesji). To tylko obrazy i opis
  // aplikacji, bez żadnych danych. Wyliczone dokładnie, bez prefiksów.
  const isBrandFile = BRAND_FILES.test(path);

  if (!signedIn && !isApi && !isLogin && !isAuthFlow && !isLanding && !isReel && !isBrandFile) {
    // Zapamiętujemy, dokąd chciał wejść; po zalogowaniu strona /login odesła go tam (tylko ścieżki wewnątrz aplikacji).
    const loginUrl = new URL("/login", request.url);
    const next = safeNextPath(path + request.nextUrl.search);
    if (next && next !== "/") loginUrl.searchParams.set("next", next);
    const redirect = NextResponse.redirect(loginUrl);
    supabaseResponse.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }

  return supabaseResponse;
}
