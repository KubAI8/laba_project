// Ustawienia wyszukiwania w bazie wiedzy — JEDNO miejsce w kodzie. Używa ich narzędzie searchKnowledge (serwer)
// i lista źródeł pod odpowiedzią (przeglądarka), dlatego plik nie ma żadnych zależności.

// Ile najlepszych fragmentów zwraca wyszukiwanie.
export const KNOWLEDGE_RESULT_COUNT = 3;

// Górna granica parametru `ile`: pytanie o całą listę lub dokument („przedstaw cennik”) agent załatwia jednym wyszukiwaniem
// z większą liczbą fragmentów, zamiast kilku wyszukiwań po 3.
export const KNOWLEDGE_MAX_RESULTS = 8;

// Najwyżej tyle wyszukiwań w jednej odpowiedzi agenta (np. cena i stawka VAT). Limit to sufit, nie cel.
export const KNOWLEDGE_MAX_SEARCHES = 2;

// Próg podobieństwa (0–1): fragmenty poniżej nie trafiają do modelu i nie liczą się jako źródło.
//
// Dobrany na próbach (2026-11-22, openai/text-embedding-3-small, baza Studio Nova: 38 fragmentów, 19 oznaczonych pytań):
// - trafne fragmenty (odpowiadają na pytanie): podobieństwo 0,522–0,811 (14 trafień),
// - pytania spoza dziedziny (pogoda, żurek): najlepsze trafienie tylko 0,308,
// - pytania z dziedziny, ale bez odpowiedzi w bazie (30 minut, NIP, kurs): sąsiednie fragmenty aż do 0,78 — samo podobieństwo
//   nie odróżni „podobnego tematu” od odpowiedzi, to ocenia model (zasada w instrukcji agenta),
// - zamiatanie progu: 0,50 zostawia 14/14 trafnych (57 szumu), 0,55–0,60 gubi jeden trafny (0,522), 0,65 już trzy.
// Stąd 0,50: tuż pod najsłabszym trafnym, bez utraty żadnego trafnego, a odcina wszystko spoza dziedziny i słabe sąsiedztwa.
export const KNOWLEDGE_MIN_SIMILARITY = 0.5;
