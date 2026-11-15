import { cookies } from "next/headers";
import {
  SESSION_COOKIE,
  checkPassword,
  cookieOptions,
  createSessionToken,
  getAuthConfig,
} from "../../../lib/session";

// Limit prób na adres IP. UWAGA: licznik żyje w pamięci jednego procesu.
// Lokalnie działa, ale na hostingu (wiele instancji, restarty) NIE jest
// globalną ochroną — tam potrzebny jest limit po stronie platformy (np. WAF).
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const attempts = new Map<string, { count: number; resetAt: number }>();

function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
}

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
  let entry = attempts.get(ip);
  if (!entry || entry.resetAt < now) {
    entry = { count: 0, resetAt: now + WINDOW_MS };
    attempts.set(ip, entry);
  }
  if (entry.count >= MAX_ATTEMPTS) {
    const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
    return new Response("Za dużo prób. Spróbuj ponownie później.", {
      status: 429,
      headers: { "Retry-After": String(retryAfter) },
    });
  }

  const body = await req.json().catch(() => null);
  const password = typeof body?.password === "string" ? body.password : "";

  if (!checkPassword(password, config.password)) {
    entry.count++;
    // Krótkie opóźnienie spowalnia zgadywanie.
    await new Promise((r) => setTimeout(r, 500));
    return new Response("Nieprawidłowe hasło.", { status: 401 });
  }

  attempts.delete(ip);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, createSessionToken(config.secret), cookieOptions);
  return new Response(null, { status: 204 });
}
