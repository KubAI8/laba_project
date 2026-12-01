// Jak pokazać zalogowaną osobę w nagłówku: imię i avatar z konta Google, a przy koncie e-mail sam adres. Nazwy pól sprawdzone
// w prawdziwych danych konta Google (auth.users.raw_user_meta_data: full_name, name, avatar_url, picture, email…).
// To wyłącznie podpis w interfejsie — o dostępie i danych decyduje serwer (getClaims, RLS), nie te pola.
export type AccountDisplay = { label: string; avatar: string | null; title: string };

type UserLike = { email?: string | null; user_metadata?: Record<string, unknown> | null } | null | undefined;

const text = (value: unknown, max: number): string | null => {
  if (typeof value !== "string") return null;
  const clean = value.replace(/\s+/g, " ").trim().slice(0, max);
  return clean || null;
};

// Avatar tylko z adresu https (pola metadanych użytkownik może zmienić sam, więc nie wpuszczamy javascript:, data: ani http:).
const httpsUrl = (value: unknown): string | null => {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
};

export function accountDisplay(user: UserLike): AccountDisplay | null {
  if (!user) return null;
  const meta = user.user_metadata ?? {};
  const email = text(user.email, 254);
  // full_name i avatar_url ujednolica Supabase; name i picture to te same dane w nazwach od Google — zapas, gdyby czegoś brakowało.
  const name = text(meta.full_name, 60) ?? text(meta.name, 60);
  const avatar = httpsUrl(meta.avatar_url) ?? httpsUrl(meta.picture);
  const label = name ?? email;
  if (!label) return null;
  return { label, avatar, title: email ? `Zalogowano jako ${email}` : `Zalogowano jako ${label}` };
}
