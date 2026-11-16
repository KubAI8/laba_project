import { tool } from "ai";
import { z } from "zod";

const TIME_ZONE = "Europe/Warsaw";

// Czysta funkcja z parametrem `now` — łatwo ją przetestować na stałej dacie.
export function getWarsawTime(now: Date = new Date()) {
  const part = (options: Intl.DateTimeFormatOptions, locale = "pl-PL") =>
    new Intl.DateTimeFormat(locale, { timeZone: TIME_ZONE, ...options }).format(now);

  return {
    // Format RRRR-MM-DD (en-CA) ułatwia modelowi liczenie „za ile dni”.
    data: part({ year: "numeric", month: "2-digit", day: "2-digit" }, "en-CA"),
    dzienTygodnia: part({ weekday: "long" }),
    godzina: part({ hour: "2-digit", minute: "2-digit", hour12: false }),
    strefa: TIME_ZONE,
  };
}

export const aktualnyCzas = tool({
  description:
    "Zwraca dzisiejszą datę (RRRR-MM-DD), dzień tygodnia i godzinę w Polsce (Europe/Warsaw). " +
    "Użyj zawsze, gdy pytanie zależy od bieżącej daty lub godziny: „dziś”, „jutro”, „wczoraj”, " +
    "„w ten weekend”, „ile zostało do…”, „która godzina”. Nie zgaduj daty z pamięci. " +
    "Do daty w przyszłości („za N dni”, ważność oferty, termin płatności) użyj od razu dataZaDni — zwraca też dzisiejszą datę.",
  inputSchema: z.object({}),
  execute: async () => getWarsawTime(),
});

// Data „za N dni” liczona w kalendarzu polskim, nie przez dodanie N × 24 h:
// przy zmianie czasu (doba 23 h lub 25 h) dodawanie godzin potrafi przesunąć wynik o dzień.
export function addDaysWarsaw(days: number, now: Date = new Date()) {
  const [year, month, day] = getWarsawTime(now).data.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1, day + days));
  return {
    dzis: getWarsawTime(now).data,
    liczbaDni: days,
    data: target.toISOString().slice(0, 10),
    dzienTygodnia: new Intl.DateTimeFormat("pl-PL", { weekday: "long", timeZone: "UTC" }).format(target),
  };
}

export const dataZaDni = tool({
  description:
    "Liczy datę za podaną liczbę dni od dziś (strefa Europe/Warsaw) i zwraca ją z dniem tygodnia. " +
    "Użyj do terminów: ważność oferty („ważna 14 dni”), termin płatności, „za 30 dni”, „za tydzień”. " +
    "Wynik (data i dzień tygodnia) wystarcza, gdy pytanie dotyczy tylko daty — wtedy nie sprawdzaj świąt. " +
    "Nie licz dat samodzielnie.",
  inputSchema: z.object({
    liczbaDni: z.number().int().min(0).max(366).describe("Ile dni od dziś, np. 14 dla oferty ważnej 14 dni."),
  }),
  execute: async ({ liczbaDni }) => addDaysWarsaw(liczbaDni),
});
