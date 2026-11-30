// Skaner dostępu na ekranie logowania (NEXUS 2100): stany formularza zamiast samego „Sprawdzam…” i czerwonego akapitu — skanowanie
// hasła (żądanie leci), odrzucenie (401), przyznanie (sukces, tuż przed wejściem) oraz blokada po zbyt wielu próbach (429, z
// odliczaniem), niedostępne logowanie (503) i błąd połączenia. Wszystko w jednej pigułce pod formularzem. Czysta logika.
export type Access = "idle" | "scanning" | "denied" | "granted" | "locked" | "unavailable" | "failed" | "loggedout";
export type Shown = Exclude<Access, "idle">;

// Widoczny napis pigułki (przy blokadzie dochodzi odliczanie).
export const ACCESS_LABELS: Record<Shown, string> = {
  scanning: "Skanuję…",
  denied: "Dostęp odrzucony",
  granted: "Dostęp przyznany",
  locked: "Za dużo prób · odczekaj",
  unavailable: "Logowanie niedostępne · brak konfiguracji serwera",
  failed: "Nie udało się zalogować · spróbuj ponownie",
  loggedout: "Wylogowano · do zobaczenia",
};

export const ACCESS_GLYPHS: Record<Shown, string> = { scanning: "◉", denied: "△", granted: "✓", locked: "⊘", unavailable: "⊘", failed: "△", loggedout: "○" };

// Powód ogłaszany tylko czytnikom ekranu, gdy widoczny napis go nie zawiera (widocznie mówi o nim sama pigułka).
export const ACCESS_SR_HINTS: Partial<Record<Shown, string>> = { denied: "nieprawidłowy e-mail lub hasło" };

// Wylogowanie przeładowuje stronę, więc znacznik w sessionStorage przenosi informację na ekran logowania, który pokazuje ją w pigułce.
export const LOGOUT_FLAG = "nexus:logged-out";

// Jak długo widać „Dostęp przyznany”, zanim strona przejdzie dalej (przy wyłączonym ruchu przechodzimy od razu).
export const GRANTED_MS = 700;
// Jak długo trwa drżenie pola po odrzuceniu hasła.
export const SHAKE_MS = 500;
// Gdy odpowiedź 429 nie niesie poprawnego Retry-After, odliczamy tyle sekund (tyle trwa pierwsza blokada).
export const LOCK_FALLBACK_S = 60;
export const LOCK_MAX_S = 3600;

// Stan po odpowiedzi serwera.
export function accessFor(response: { ok: boolean; status: number }): Access {
  if (response.ok) return "granted";
  switch (response.status) {
    case 401:
      return "denied";
    case 429:
      return "locked";
    case 503:
      return "unavailable";
    default:
      return "failed";
  }
}

// Sekundy z nagłówka Retry-After (dodatnia liczba całkowita); brak albo śmieci = LOCK_FALLBACK_S, nie więcej niż LOCK_MAX_S.
export function retryAfterSeconds(header: string | null): number {
  const seconds = Number.parseInt(header ?? "", 10);
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, LOCK_MAX_S) : LOCK_FALLBACK_S;
}
