// Skaner dostępu na ekranie logowania (NEXUS 2100): trzy prawdziwe stany formularza zamiast samego „Sprawdzam…” —
// skanowanie hasła (żądanie leci), odrzucenie (401) i przyznanie (po sukcesie, tuż przed wejściem do aplikacji). Czysta logika.
export type Access = "idle" | "scanning" | "denied" | "granted";

export const ACCESS_LABELS: Record<Exclude<Access, "idle">, string> = {
  scanning: "Skanuję…",
  denied: "Dostęp odrzucony",
  granted: "Dostęp przyznany",
};

export const ACCESS_GLYPHS: Record<Exclude<Access, "idle">, string> = { scanning: "◉", denied: "△", granted: "✓" };

// Jak długo widać „Dostęp przyznany”, zanim strona przejdzie dalej (przy wyłączonym ruchu przechodzimy od razu).
export const GRANTED_MS = 700;
// Jak długo trwa drżenie pola po odrzuceniu hasła.
export const SHAKE_MS = 500;

// Stan po odpowiedzi serwera: sukces = przyznany, 401 (złe hasło) = odrzucony. Inne błędy (za dużo prób, brak konfiguracji,
// awaria) to nie „odrzucenie dostępu”, więc pokazują tylko zwykły komunikat bez skanera.
export function accessFor(response: { ok: boolean; status: number }): Access {
  if (response.ok) return "granted";
  return response.status === 401 ? "denied" : "idle";
}
