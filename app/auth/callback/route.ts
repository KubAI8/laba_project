import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "../../../lib/auth/server";
import { DEFAULT_AFTER_LOGIN, safeNextPath } from "../../../lib/auth/redirect";
import type { OAuthErrorCode } from "../../../lib/auth/errors";

// Powrót od Google (wzorzec z dokumentacji Supabase dla Next.js): wymiana jednorazowego kodu na sesję i przejście do czatu (albo tam,
// dokąd ktoś szedł). Dwie zmiany względem przykładu z dokumentacji:
//  - ?next= sprawdza safeNextPath (przykład przepuszcza każdy adres zaczynający się od „/”, także „//obca-strona”);
//  - adres przekierowania budujemy z adresu tego żądania, a nie z nagłówka X-Forwarded-Host (nie ufamy nagłówkom od klienta).
// Błąd albo anulowanie u Google = powrót na /login z kodem z listy w lib/auth/errors.ts (komunikat po polsku pokazuje strona logowania).
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const next = safeNextPath(searchParams.get("next")) ?? DEFAULT_AFTER_LOGIN;

  const backToLogin = (code: OAuthErrorCode) => {
    const url = new URL("/login", origin);
    url.searchParams.set("blad", code);
    if (next !== DEFAULT_AFTER_LOGIN) url.searchParams.set("next", next);
    return NextResponse.redirect(url);
  };

  // Odmowa na ekranie Google to standardowy błąd OAuth „access_denied”; każdy inny błąd dostawcy to „nie udało się”.
  const providerError = searchParams.get("error") ?? searchParams.get("error_code");
  if (providerError) {
    const cancelled = searchParams.get("error") === "access_denied" || searchParams.get("error_code") === "access_denied";
    return backToLogin(cancelled ? "google-anulowane" : "google");
  }

  const code = searchParams.get("code");
  if (!code) return backToLogin("google");

  const supabase = await createClient();
  if (!supabase) return backToLogin("google");
  try {
    // sb_flow_id przychodzi tylko przy włączonym appendPkceFlowIdToRedirects; bez niego biblioteka bierze ostatni zapisany weryfikator.
    const flowId = searchParams.get("sb_flow_id");
    const { error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
    if (error) return backToLogin("google");
  } catch {
    return backToLogin("google");
  }
  return NextResponse.redirect(new URL(next, origin));
}
