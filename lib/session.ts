import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const SESSION_COOKIE = "chat_session";
export const SESSION_MAX_AGE = 60 * 60 * 8; // 8 godzin, w sekundach

// Brak konfiguracji = brak dostępu. Nigdy nie wyłączamy ochrony po cichu.
export function getAuthConfig() {
  const password = process.env.CHAT_PASSWORD;
  const secret = process.env.SESSION_SECRET;
  if (!password || !secret || secret.length < 32) return null;
  return { password, secret };
}

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

// Porównanie w stałym czasie — nie zdradza, ile znaków się zgadza.
function safeEqual(a: string, b: string) {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function checkPassword(given: string, expected: string) {
  return safeEqual(given, expected);
}

// Token: "<czas wygaśnięcia>.<podpis>" — bez hasła w środku.
export function createSessionToken(secret: string) {
  const expiresAt = String(Date.now() + SESSION_MAX_AGE * 1000);
  return `${expiresAt}.${sign(expiresAt, secret)}`;
}

export function isValidSession(token: string | undefined) {
  const config = getAuthConfig();
  if (!config || !token) return false;

  const [expiresAt, signature] = token.split(".");
  if (!expiresAt || !signature) return false;
  if (!safeEqual(signature, sign(expiresAt, config.secret))) return false;

  return Number(expiresAt) > Date.now();
}

export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SESSION_MAX_AGE,
};

// Bramka dla endpointów API: odpowiedź 401, gdy brak ważnej sesji, albo null, gdy można działać dalej.
// Wywoływana jako pierwsza — przed modelem i przed zewnętrznymi API.
export async function requireSession(): Promise<Response | null> {
  const cookieStore = await cookies();
  if (isValidSession(cookieStore.get(SESSION_COOKIE)?.value)) return null;
  return Response.json({ ok: false, message: "Brak dostępu. Zaloguj się hasłem warsztatowym." }, { status: 401 });
}
