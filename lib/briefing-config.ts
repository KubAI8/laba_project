import type { CountryCode } from "./holidays.ts";

// Ustawienia porannej odprawy zespołu. Miasto, waluty i kraj świąt zmienia się tylko tutaj.
// (Temat prasówki: NEWS_TOPIC w lib/news.ts.)
export const BRIEFING_CITY = "Warszawa";
export const BRIEFING_CURRENCIES: readonly string[] = ["EUR", "USD"];
export const BRIEFING_HOLIDAY_COUNTRY: CountryCode = "PL";
