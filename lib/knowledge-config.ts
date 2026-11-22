// Ustawienia wyszukiwania w bazie wiedzy — JEDNO miejsce w kodzie. Używa ich narzędzie searchKnowledge (serwer)
// i lista źródeł pod odpowiedzią (przeglądarka), dlatego plik nie ma żadnych zależności.

// Ile najlepszych fragmentów zwraca wyszukiwanie.
export const KNOWLEDGE_RESULT_COUNT = 3;

// Najwyżej tyle wyszukiwań w jednej odpowiedzi agenta (np. cena i stawka VAT). Limit to sufit, nie cel.
export const KNOWLEDGE_MAX_SEARCHES = 2;

// Próg podobieństwa (0–1): fragmenty poniżej nie trafiają do modelu i nie liczą się jako źródło.
// Do dostrojenia na próbach — patrz komentarz z wynikami prób przy zmianie wartości.
export const KNOWLEDGE_MIN_SIMILARITY = 0.35;
