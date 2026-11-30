import { createClient } from "../../../../lib/auth/server";
import { authErrorMessage } from "../../../../lib/auth/errors";
import { LOCK_FALLBACK_S } from "../../../../lib/access-status";
import { lockedFor, refresh, registerFailure, type Entry } from "../../../../lib/login-limit";

// JEDYNY endpoint w app/api dostępny bez sesji: to on tę sesję zakłada. Logowanie idzie przez serwer (a nie prosto z przeglądarki do
// Supabase), bo tylko tu da się liczyć próby: po 5 błędnych hasłach z jednego adresu IP blokada trwa 1 minutę, potem 3, 5, 10 i 15
// (lib/login-limit.ts). Hasło sprawdza Supabase; ciasteczka sesji ustawia @supabase/ssr przez createClient().
// UWAGA: licznik żyje w pamięci jednego procesu. Lokalnie działa, ale na hostingu (wiele instancji, restarty) NIE jest globalną
// ochroną — tam potrzebny jest limit po stronie platformy. Samo Supabase też ma własny limit żądań (kod 429).
const attempts = new Map<string, Entry>();

function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
}

const tooMany = (seconds: number) =>
  Response.json(
    { ok: false, message: "Za dużo prób. Spróbuj ponownie później." },
    { status: 429, headers: { "Retry-After": String(seconds) } },
  );

export async function POST(req: Request) {
  const ip = clientIp(req);
  const now = Date.now();
  const entry = refresh(attempts.get(ip), now);
  attempts.set(ip, entry);
  const wait = lockedFor(entry, now);
  if (wait > 0) return tooMany(wait);

  const body = await req.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password || email.length > 320 || password.length > 1024) {
    return Response.json({ ok: false, message: "Podaj e-mail i hasło." }, { status: 400 });
  }

  const supabase = await createClient();
  if (!supabase) {
    return Response.json({ ok: false, message: "Logowanie wyłączone: brak konfiguracji Supabase na serwerze." }, { status: 503 });
  }

  let error;
  try {
    ({ error } = await supabase.auth.signInWithPassword({ email, password }));
  } catch {
    return Response.json({ ok: false, message: authErrorMessage({ status: 0 }) }, { status: 502 });
  }

  if (error) {
    if (error.code === "invalid_credentials") {
      const failure = registerFailure(entry, now);
      attempts.set(ip, failure.entry);
      // Krótkie opóźnienie spowalnia zgadywanie.
      await new Promise((r) => setTimeout(r, 500));
      // Błąd, który uruchomił blokadę, od razu zwraca odliczanie, a nie zwykłe „złe dane”.
      return failure.lockSeconds > 0
        ? tooMany(failure.lockSeconds)
        : Response.json({ ok: false, message: authErrorMessage(error) }, { status: 401 });
    }
    // Własny limit Supabase: oddajemy go dalej jako blokadę z odliczaniem.
    if (error.status === 429) return tooMany(LOCK_FALLBACK_S);
    if (error.name === "AuthRetryableFetchError" || error.status === 0) {
      return Response.json({ ok: false, message: authErrorMessage(error) }, { status: 502 });
    }
    // Inne odmowy (np. niepotwierdzony e-mail): komunikat po polsku, bez doliczania próby do blokady.
    return Response.json({ ok: false, message: authErrorMessage(error) }, { status: 403 });
  }

  attempts.delete(ip);
  return Response.json({ ok: true });
}
