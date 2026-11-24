import type { NextRequest } from "next/server";
import { updateSession } from "./lib/auth/proxy";

// Next.js 16: plik pośredniczący nazywa się proxy.ts (dawniej middleware.ts).
// Proxy tylko odświeża sesję i robi szybkie przekierowanie. Prawdziwą kontrolę dostępu robi serwer
// w każdej stronie i endpoincie (getUser / requireSession) — proxy to nie jest zabezpieczenie.
export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    // Wszystko oprócz plików statycznych Next i obrazków (wzorzec z przykładu Supabase).
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
