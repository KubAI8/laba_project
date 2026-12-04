// Dzielenie wklejonego tekstu na maile. Osobny plik bez zależności: używa go serwer (endpoint) i strona (limit w opisie pola).
export const MAX_EMAILS = 10;
export const MAX_EMAIL_LENGTH = 4000;

// Separatorem jest linia z samymi trzema myślnikami (spacje wokół nie przeszkadzają). Puste kawałki pomijamy.
export function splitEmails(text: string): string[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/^[ \t]*---[ \t]*$/m)
    .map((part) => part.trim())
    .filter(Boolean);
}

// Z przeglądarki czytamy wyłącznie pole "text". Zła liczba maili = błąd całego żądania; nic nie jest po cichu obcinane.
export function readTriageRequest(body: unknown): { ok: true; emails: string[] } | { ok: false; message: string } {
  const text = (body as { text?: unknown } | null)?.text;
  const emails = typeof text === "string" ? splitEmails(text) : [];
  if (emails.length === 0) return { ok: false, message: "Wklej przynajmniej jeden mail." };
  if (emails.length > MAX_EMAILS) {
    return { ok: false, message: `Najwyżej ${MAX_EMAILS} maili naraz — wklejono ${emails.length}.` };
  }
  return { ok: true, emails };
}

// Kolejność kart i podsumowanie. Priorytet od najwyższego; przy tym samym zostaje kolejność maili, a nieudane są na końcu.
export const EMAIL_PRIORITIES = ["wysoki", "średni", "niski"] as const;
export type EmailPriority = (typeof EMAIL_PRIORITIES)[number];
type Ranked = { ok: boolean; email?: { priorytet: EmailPriority } };

const rank = (item: Ranked) => (item.ok && item.email ? EMAIL_PRIORITIES.indexOf(item.email.priorytet) : EMAIL_PRIORITIES.length);

// `number` to numer maila we wklejonym tekście (od 1) — po sortowaniu nie da się go odczytać z pozycji karty.
export function sortByPriority<T extends Ranked>(items: T[]): { item: T; number: number }[] {
  return items.map((item, index) => ({ item, number: index + 1 })).sort((a, b) => rank(a.item) - rank(b.item) || a.number - b.number);
}

export function countPriorities(items: Ranked[]) {
  const counts = { wysoki: 0, "średni": 0, niski: 0, nieudane: 0 };
  for (const item of items) counts[item.ok && item.email ? item.email.priorytet : "nieudane"]++;
  return counts;
}

// Dzieli szkic na zwykły tekst i znaczniki [DO UZUPEŁNIENIA: …] (nieparzyste elementy), żeby strona mogła je wyróżnić.
export const splitMarkers = (draft: string): string[] => draft.split(/(\[DO UZUPEŁNIENIA:[^\]]*\])/);
