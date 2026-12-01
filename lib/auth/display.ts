// Jak pokazać zalogowaną osobę w doku: avatar i samo imię. Imię bierzemy z profilu (to, co osoba ustawiła), a gdy go nie ma —
// pierwsze słowo imienia z konta Google, a przy koncie e-mail część adresu przed „@” (nigdy pełny adres ani imię z nazwiskiem).
// Nazwy pól Google sprawdzone w prawdziwych danych konta (auth.users.raw_user_meta_data: full_name, name, avatar_url, picture, email…).
// To wyłącznie podpis w interfejsie — o dostępie i danych decyduje serwer (getClaims, RLS), nie te pola.
export type AccountDisplay = { label: string; initial: string; avatar: string | null; title: string };

type Metadata = Record<string, unknown> | null | undefined;
type UserLike = { email?: string | null; user_metadata?: Metadata } | null | undefined;

// Zdarzenie na window po zmianie profilu (np. imienia na stronie /profile): dok czyta imię od nowa, bez przeładowania strony.
export const PROFILE_UPDATED_EVENT = "agent:profile-updated";

const text = (value: unknown, max: number): string | null => {
  if (typeof value !== "string") return null;
  const clean = value.replace(/\s+/g, " ").trim().slice(0, max);
  return clean || null;
};

// Pierwsze słowo z wielką literą: „jakub pieśniak” → „Jakub”. Tylko litery (i łącznik, apostrof), żeby pasowało do zasad imienia w profilu.
export function firstName(value: unknown): string | null {
  const word = text(value, 120)?.split(" ")[0] ?? "";
  if (!/^\p{L}[\p{L}'’-]{0,39}$/u.test(word)) return null;
  return word.charAt(0).toLocaleUpperCase("pl-PL") + word.slice(1);
}

// Imię z konta Google: full_name ujednolica Supabase, name to te same dane w nazwie od Google (zapas).
export function googleFirstName(meta: Metadata): string | null {
  return firstName(meta?.full_name) ?? firstName(meta?.name);
}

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

export function accountDisplay(user: UserLike, profileName: string | null = null): AccountDisplay | null {
  if (!user) return null;
  const meta = user.user_metadata ?? {};
  const email = text(user.email, 254);
  const emailName = email ? (text(email.split("@")[0], 40) ?? null) : null;
  const label = firstName(profileName) ?? googleFirstName(meta) ?? emailName;
  if (!label) return null;
  const avatar = httpsUrl(meta.avatar_url) ?? httpsUrl(meta.picture);
  return {
    label,
    initial: label.charAt(0).toLocaleUpperCase("pl-PL"),
    avatar,
    title: email ? `Profil i konto · zalogowano jako ${email}` : "Profil i konto",
  };
}
