import { timingSafeEqual } from "node:crypto";

// Bramka dla endpointów wywoływanych przez automat (cron, webhook): nie ma tam zalogowanej osoby, jest sekret
// w nagłówku Authorization. Zwraca 401 albo null, gdy można działać dalej. Wywoływana jako pierwsza.
// Brak zmiennej = brak dostępu.
export function requireBearerSecret(req: Request, envName: "CRON_SECRET" | "WEBHOOK_SECRET"): Response | null {
  const secret = process.env[envName];
  if (secret) {
    const expected = Buffer.from(`Bearer ${secret}`);
    const given = Buffer.from(req.headers.get("authorization") ?? "");
    // timingSafeEqual: czas porównania nie zdradza, ile znaków się zgadza.
    if (given.length === expected.length && timingSafeEqual(given, expected)) return null;
  } else {
    console.warn(`Brak zmiennej ${envName} — endpoint dla automatu odrzuca każde wywołanie.`);
  }
  const message = secret ? "Brak dostępu." : `Brak dostępu: na serwerze nie ustawiono zmiennej ${envName}.`;
  return Response.json({ ok: false, error: message, message }, { status: 401 });
}
