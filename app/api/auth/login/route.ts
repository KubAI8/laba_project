import { createClient } from "../../../../lib/auth/server";
import { authErrorMessage } from "../../../../lib/auth/errors";
import { LOCK_FALLBACK_S } from "../../../../lib/access-status";
import { lockedFor, longestLock, prune, refresh, registerFailure, type Entry } from "../../../../lib/login-limit";

// JEDYNY endpoint w app/api dostępny bez sesji: to on tę sesję zakłada. Logowanie idzie przez serwer (a nie prosto z przeglądarki do
// Supabase), bo tylko tu da się liczyć próby: po 5 błędnych hasłach blokada trwa 1 minutę, potem 3, 5, 10 i 15 (lib/login-limit.ts).
// Hasło sprawdza Supabase; ciasteczka sesji ustawia @supabase/ssr przez createClient().
//
// Próby liczymy DWA razy, a blokada obowiązuje, gdy zablokowany jest którykolwiek licznik:
//  - po adresie IP z nagłówka platformy (x-vercel-forwarded-for, który Vercel nadpisuje prawdziwym adresem). Nagłówka
//    X-Forwarded-For NIE czytamy, bo ustawia go klient: zmiana go przy każdej próbie omijałaby blokadę. Bez platformy
//    (lokalnie) wszyscy trafiają do jednego koszyka „local”;
//  - po e-mailu konta (bez względu na wielkość liter), więc zgadywanie hasła do jednego konta blokuje się niezależnie od adresu.
//    Cena: ktoś obcy może zablokować cudze konto celowo wpisując błędne hasła (na najwyżej 15 minut).
// Poprawne logowanie zeruje tylko licznik e-maila, a nie adresu: inaczej atakujący z własnym kontem zerowałby sobie próby.
// UWAGA: liczniki żyją w pamięci jednego procesu. Lokalnie działa, ale na hostingu (wiele instancji, restarty) NIE jest globalną
// ochroną — tam potrzebny jest też limit po stronie platformy. Samo Supabase ma własny limit żądań (kod 429).
const attempts = new Map<string, Entry>();

function clientIp(req: Request) {
  return req.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim() || "local";
}

const tooMany = (seconds: number) =>
  Response.json(
    { ok: false, message: "Za dużo prób. Spróbuj ponownie później." },
    { status: 429, headers: { "Retry-After": String(seconds) } },
  );

export async function POST(req: Request) {
  const now = Date.now();
  const ipKey = `ip:${clientIp(req)}`;
  const ipEntry = refresh(attempts.get(ipKey), now);
  const ipWait = lockedFor(ipEntry, now);
  if (ipWait > 0) return tooMany(ipWait);

  const body = await req.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password || email.length > 320 || password.length > 1024) {
    return Response.json({ ok: false, message: "Podaj e-mail i hasło." }, { status: 400 });
  }

  const emailKey = `email:${email.toLowerCase()}`;
  const emailEntry = refresh(attempts.get(emailKey), now);
  const emailWait = lockedFor(emailEntry, now);
  if (emailWait > 0) return tooMany(emailWait);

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
      // Wpisy powstają dopiero przy błędnym haśle (a nie przy każdym żądaniu), a mapa ma górny limit rozmiaru.
      const byIp = registerFailure(ipEntry, now);
      const byEmail = registerFailure(emailEntry, now);
      attempts.set(ipKey, byIp.entry);
      attempts.set(emailKey, byEmail.entry);
      prune(attempts, now);
      // Krótkie opóźnienie spowalnia zgadywanie.
      await new Promise((r) => setTimeout(r, 500));
      // Błąd, który uruchomił blokadę, od razu zwraca odliczanie, a nie zwykłe „złe dane”.
      const lock = longestLock(byIp.lockSeconds, byEmail.lockSeconds);
      return lock > 0 ? tooMany(lock) : Response.json({ ok: false, message: authErrorMessage(error) }, { status: 401 });
    }
    // Własny limit Supabase: oddajemy go dalej jako blokadę z odliczaniem.
    if (error.status === 429) return tooMany(LOCK_FALLBACK_S);
    if (error.name === "AuthRetryableFetchError" || error.status === 0) {
      return Response.json({ ok: false, message: authErrorMessage(error) }, { status: 502 });
    }
    // Inne odmowy (np. niepotwierdzony e-mail): komunikat po polsku, bez doliczania próby do blokady.
    return Response.json({ ok: false, message: authErrorMessage(error) }, { status: 403 });
  }

  attempts.delete(emailKey);
  return Response.json({ ok: true });
}
