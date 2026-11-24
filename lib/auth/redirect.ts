// Dokąd wrócić po zalogowaniu. Adres pochodzi z paska przeglądarki (?next=…), więc traktujemy go jak dane od obcego:
// przepuszczamy wyłącznie ścieżki wewnątrz tej aplikacji. Inaczej ktoś mógłby wysłać link do /login?next=https://zlosliwa.pl
// i po poprawnym logowaniu przenieść ofiarę na obcą stronę („open redirect”).
const INTERNAL_BASE = "http://wewnetrzny.invalid";

export function safeNextPath(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 2048) return null;
  // Tylko ścieżka zaczynająca się od jednego „/”. „//host” i „/\host” przeglądarki czytają jako obcy adres.
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  // Backslash i znaki sterujące (tabulator, nowa linia) przeglądarki po cichu usuwają lub zamieniają, co zmienia sens adresu.
  if (/[\\\u0000-\u001f\u007f]/.test(raw)) return null;

  let url: URL;
  try {
    url = new URL(raw, INTERNAL_BASE);
  } catch {
    return null;
  }
  if (url.origin !== INTERNAL_BASE) return null;

  // Nie wracamy na /login (pętla) ani do endpointów API (to nie są strony).
  const path = url.pathname;
  if (path === "/login" || path.startsWith("/login/") || path === "/api" || path.startsWith("/api/")) return null;

  return path + url.search + url.hash;
}

export const DEFAULT_AFTER_LOGIN = "/";
