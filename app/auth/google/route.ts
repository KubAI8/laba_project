import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "../../../lib/auth/server";
import { DEFAULT_AFTER_LOGIN, safeNextPath } from "../../../lib/auth/redirect";

// Start logowania przez Google (wzorzec z dokumentacji Supabase: trasa na serwerze woła signInWithOAuth i przekierowuje 303 na data.url).
// Przepływ PKCE: signInWithOAuth zapisuje weryfikator kodu w ciasteczku (przez cookies() w lib/auth/server.ts), a trasa /auth/callback
// wymienia kod od Google na sesję. Client ID i Client Secret są w panelu Supabase, nie w kodzie.
// Adres powrotu powstaje z adresu, pod którym aplikacja właśnie działa (localhost, podgląd albo produkcja na Vercelu) — nic na sztywno.
// POST z formularza (a nie link), żeby przeglądarka nie zaczynała logowania przy wstępnym pobieraniu stron.
export async function POST(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const form = await request.formData().catch(() => null);
  // ?next= przyszło z paska przeglądarki: tylko ścieżki wewnątrz aplikacji.
  const next = safeNextPath(form?.get("next")) ?? DEFAULT_AFTER_LOGIN;
  const failed = () => NextResponse.redirect(new URL("/login?blad=google", origin), 303);

  const supabase = await createClient();
  if (!supabase) return failed();

  const callback = new URL("/auth/callback", origin);
  callback.searchParams.set("next", next);
  try {
    const { data, error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: callback.toString() } });
    if (error || !data?.url) return failed();
    return NextResponse.redirect(data.url, 303);
  } catch {
    return failed();
  }
}
