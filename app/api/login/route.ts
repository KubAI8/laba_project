import { cookies } from "next/headers";
import {
  SESSION_COOKIE,
  checkPassword,
  cookieOptions,
  createSessionToken,
  getAuthConfig,
} from "../../../lib/session";
import { lockedFor, refresh, registerFailure, type Entry } from "../../../lib/login-limit";

// Limit prób na adres IP z rosnącą blokadą (1, 3, 5, 10, 15 minut — lib/login-limit.ts). UWAGA: licznik żyje w pamięci jednego
// procesu. Lokalnie działa, ale na hostingu (wiele instancji, restarty) NIE jest globalną ochroną — tam potrzebny jest limit po
// stronie platformy (np. WAF).
const attempts = new Map<string, Entry>();

function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
}

const tooMany = (seconds: number) =>
  new Response("Za dużo prób. Spróbuj ponownie później.", { status: 429, headers: { "Retry-After": String(seconds) } });

export async function POST(req: Request) {
  const config = getAuthConfig();
  if (!config) {
    return new Response(
      "Logowanie wyłączone: brak CHAT_PASSWORD lub SESSION_SECRET na serwerze.",
      { status: 503 },
    );
  }

  const ip = clientIp(req);
  const now = Date.now();
  const entry = refresh(attempts.get(ip), now);
  attempts.set(ip, entry);
  const wait = lockedFor(entry, now);
  if (wait > 0) return tooMany(wait);

  const body = await req.json().catch(() => null);
  const password = typeof body?.password === "string" ? body.password : "";

  if (!checkPassword(password, config.password)) {
    const failure = registerFailure(entry, now);
    attempts.set(ip, failure.entry);
    // Krótkie opóźnienie spowalnia zgadywanie.
    await new Promise((r) => setTimeout(r, 500));
    // Błąd, który uruchomił blokadę, od razu zwraca odliczanie, a nie zwykłe „złe hasło”.
    return failure.lockSeconds > 0 ? tooMany(failure.lockSeconds) : new Response("Nieprawidłowe hasło.", { status: 401 });
  }

  attempts.delete(ip);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, createSessionToken(config.secret), cookieOptions);
  return new Response(null, { status: 204 });
}
