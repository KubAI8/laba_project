// Typy i opis kart asystenta podróży — bez zależności, więc może z nich korzystać też przeglądarka.

export type CardId = "pogoda" | "waluty" | "swieta" | "wikipedia" | "czas";
export type TravelCard = {
  id: CardId;
  tytul: string;
  zrodlo: string;
  pobrano: string;
} & ({ wartosc: string; szczegoly: string[]; link?: string } | { blad: string });

// Nazwa i źródło każdej karty w jednym miejscu — także dla karty, która nie zdążyła się pobrać.
export const CARD_META: Record<CardId, { tytul: string; zrodlo: string }> = {
  pogoda: { tytul: "Pogoda", zrodlo: "Open-Meteo" },
  waluty: { tytul: "Waluta", zrodlo: "NBP, tabela A" },
  swieta: { tytul: "Dni wolne", zrodlo: "Nager.Date" },
  wikipedia: { tytul: "O mieście", zrodlo: "Wikipedia" },
  czas: { tytul: "Czas na miejscu", zrodlo: "strefa IANA z Open-Meteo" },
};
export const CARD_IDS = Object.keys(CARD_META) as CardId[];


// Część wspólna każdej karty; `pobrano` podaje wywołujący (serwer i przeglądarka mają własny zegar).
export const cardBase = (id: CardId, pobrano: string) => ({ id, ...CARD_META[id], pobrano });
export const missingCard = (id: CardId, blad: string, pobrano: string): TravelCard => ({ ...cardBase(id, pobrano), blad });
