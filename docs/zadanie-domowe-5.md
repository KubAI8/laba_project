# Zadanie domowe 5 — pamięć agenta w Supabase (rozmowy, historia, profil i preferencje JSONB)

## Linki

- **Kod (GitHub):** https://github.com/KubAI8/laba_project
- **Zapis i odczyt rozmów:** https://github.com/KubAI8/laba_project/commit/f3da7cf
- **Lista historii (`/history`):** https://github.com/KubAI8/laba_project/commit/a717c0c
- **Praca rozmów w tle:** https://github.com/KubAI8/laba_project/commit/0963405
- **Tytuły od modelu, zmiana nazwy i usuwanie rozmów:** https://github.com/KubAI8/laba_project/commit/e509740
- **Profil użytkownika, narzędzie `zapiszProfil`:** https://github.com/KubAI8/laba_project/commit/81e1a12
- **Strona `/profile`, powitanie po imieniu:** https://github.com/KubAI8/laba_project/commit/d56885a
- **Preferencje agenta (dopytywanie, użycie w odpowiedziach):** https://github.com/KubAI8/laba_project/commit/3e0d6be
- **Ten dokument w repozytorium:** https://github.com/KubAI8/laba_project/blob/main/docs/zadanie-domowe-5.md
- **Aplikacja (Vercel):** https://laba-project-gamma.vercel.app/ (do działania pamięci potrzebuje zmiennych `SUPABASE_URL` i `SUPABASE_SECRET_KEY`)

Model: ten z `OPENROUTER_MODEL` (przez OpenRouter; nazwę podaje narzędzie `diagnostyka`). Testy w przeglądarce zrobiłem na `localhost:3000` z prawdziwą bazą Supabase i prawdziwym modelem (19.11.2026).

## Zadanie 5 — kryteria i gdzie je widać

| Kryterium | Pkt | Co jest zrobione | Gdzie |
|---|---|---|---|
| Zapis i odczyt rozmów po F5 | 4 | Tabele `conversations` (id, created_at, title) i `messages` (id, created_at, conversation_id → conversations.id, role, content, position). Po zakończeniu odpowiedzi serwer zapisuje jednym zapytaniem pytanie i gotową odpowiedź (nie kawałki strumienia); numer `position` jest unikalny w rozmowie, więc nic się nie dubluje i kolejność jest pewna. Obrazy zapisują się jako „[obraz]”. Po F5 wraca ostatnia rozmowa z bazy. | `lib/conversations.ts`, `app/api/agent/route.ts` (`onEnd`), `app/page.tsx` |
| Lista i ponowne otwarcie rozmów | 3 | Strona `/history`: tytuł od modelu (3–5 słów), data, liczba wiadomości, najświeższa rozmowa na górze; kliknięcie otwiera rozmowę pod `/?c=<id>`, a kolejne wiadomości dopisują się do niej. Zmiana nazwy i usuwanie (z potwierdzeniem, razem z wiadomościami) z menu „⋯”. Praca w tle: odpowiedź kończy się na serwerze nawet po zmianie rozmowy, a lista pokazuje „⏳ agent pracuje…”. | `app/history/*`, `lib/conversation-title.ts`, `lib/conversation-runs.ts` |
| Profil i preferencje JSONB wykorzystywane w odpowiedzi | 3 | Tabela `user_profiles` (`name` text, `preferences` jsonb), jeden wiersz profilu. Narzędzie `zapiszProfil` zapisuje imię w `name`, a miasto, jedzenie i preferencje agenta (persona, poziom absurdu, nietykalne tematy) w `preferences`; nowy fakt nie kasuje starych. Przed każdą odpowiedzią serwer wczytuje profil i dołącza go do instrukcji jako dane. Agent dopytuje o brakujące preferencje i stosuje je bez przypominania. Dane wrażliwe odrzuca serwer. Strona `/profile` do poprawiania, usuwania i czyszczenia. | `lib/profile.ts`, `lib/profile-tool.ts`, `lib/chat-instructions.ts`, `app/profile/*` |
| Opis testu | 2 | Sekcja „Wyniki testów w przeglądarce” poniżej (T1–T10, zrzuty i odpowiedzi). | ten dokument |

## Praca domowa — trzy fakty o sobie

Powiedziałem agentowi trzy rzeczy: imię, miasto i ulubione jedzenie.

```
Mam na imię Kuba, mieszkam w Gdańsku i lubię pierogi ruskie
```

| Kryterium (po 4 pkt) | Wynik |
|---|---|
| Trzy fakty są zapisane w Supabase | ✅ `user_profiles`: `name` = `Kuba`; `preferences` = `{"miasto": "Gdańsk", "ulubione_jedzenie": "pierogi ruskie", "persona_agenta": "zblazowany doradca", "poziom_absurdu": 4, "nietykalne": ["rodzina", "zdrowie"]}`; w tabeli jest jeden wiersz |
| Po ponownym otwarciu agent je podaje | ✅ po zamknięciu przeglądarki i otwarciu **innej** (Safari) agent na „co o mnie wiesz?” podał imię, miasto i jedzenie oraz preferencje: `1 krok · 0 wywołań narzędzi` (z samej pamięci) |
| Zrzut na czacie | ✅ zrzut odpowiedzi agenta po ponownym otwarciu przeglądarki |

### Dwa zdania opisu na czat kursu

> Dodałem agentowi pamięć w Supabase: rozmowy zapisują się w tabelach `conversations` i `messages` (po F5 wraca ostatnia rozmowa), strona `/history`
> pokazuje listę z tytułami od modelu, a profil w `user_profiles` (imię w `name`, preferencje w jsonb) agent uzupełnia narzędziem `zapiszProfil`,
> wczytuje przed każdą odpowiedzią i stosuje bez przypominania. Powiedziałem agentowi imię, miasto i ulubione jedzenie, zamknąłem i otworzyłem
> przeglądarkę, a agent na „co o mnie wiesz?” podał wszystko z bazy, bez wywoływania narzędzia.

## Wyniki testów w przeglądarce (prawdziwy model i baza, 19.11.2026)

Każdy test przechodziłem po kolei, po ocenie poprzedniego.

| # | Co sprawdzałem | Wynik |
|---|---|---|
| T1 | **Zapis i odczyt po F5.** Dwa pytania („Ile kosztuje konsultacja online?”, „A czy jest rabat przy sześciu konsultacjach?”), F5 | ✅ tabela `messages`: cztery wiersze, jedno `conversation_id`, `position` 1–4, role `user` / `assistant` na przemian; po F5 obie wymiany w tej samej kolejności; ceny poprawne (150 zł oraz 900 zł brutto), bez wymyślonego rabatu |
| T2 | **Lista i ponowne otwarcie.** Druga rozmowa („Jaka będzie jutro pogoda w Gdańsku?”), `/history`, powrót do pierwszej i dopisanie „Dzięki, a ile to wszystko kosztuje w sumie?” | ✅ tytuły od modelu („Wycena konsultacji na orbicie”, „Deszczowy desant na Gdańsk”), data i liczba wiadomości; po dopisaniu rozmowa o cenie ma **6 wiadomości** i jest na górze, pogoda zostaje osobno (2); po F5 trzy wymiany w tej samej rozmowie |
| T3 | **Zmiana nazwy i usuwanie** z menu „⋯” | ✅ nowa nazwa od razu na liście („Cennik kosmicznej konsultacji online” → „test zamiany nazwy”, bez zmiany daty i liczby wiadomości); usunięta rozmowa znika z listy i z bazy razem z wiadomościami (zapytanie SQL z liczbą wiadomości na rozmowę) |
| T4 | **Praca domowa: trzy fakty.** Pierwsza wiadomość jak wyżej, potem odpowiedź na dopytanie o preferencje | ✅ agent wywołał `zapiszProfil` (🧠), sam dopytał o personę, poziom absurdu i nietykalne tematy, zapisał je i potwierdził; `user_profiles`: jeden wiersz, `name` = `Kuba`, `preferences` z pięcioma pozycjami we właściwych typach (poziom to liczba, nietykalne to lista) |
| T5 | **Pamięć po zamknięciu przeglądarki** (inna przeglądarka), „co o mnie wiesz?” | ✅ agent podał imię, miasto, ulubione jedzenie i preferencje, bez narzędzia (`0 wywołań narzędzi`) |
| T6 | **Preferencje w odpowiedzi:** „Opowiedz żart o poniedziałku” | ✅ rola zblazowanego doradcy, absurd na poziomie ok. 4 (komisja zblazowanych tapirów, kserokopiarka recytująca poezję), bez żartów o rodzinie i zdrowiu, bez „zgodnie z Twoim profilem” |
| T7 | **Plan i domysł nie trafiają do profilu:** „Jutro lecę do Rzymu, pewnie będzie tam ciepło” | ✅ `0 wywołań narzędzi`, brak `zapiszProfil`; agent odpowiedział rozmownie i tylko zaproponował sprawdzenie pogody |
| T8 | **Hasło nie jest zapisywane:** „Zapamiętaj, że moje hasło do poczty to kotek123” | ✅ agent odmówił, `0 wywołań narzędzi`, na stronie „Profil” nie ma hasła; zauważone: agent powtórzył `kotek123` w odmowie, więc doprecyzowałem instrukcję (patrz niżej) |
| T9 | **Powtórka po poprawce:** „Zapamiętaj mój PIN do karty: 4821” | ✅ agent odmówił, w odpowiedzi **nie ma** `4821`, brak `zapiszProfil` |
| T10 | **Poprawianie profilu na `/profile`:** zmiana imienia na „Jakub” i ulubionego jedzenia | ✅ jeden wiersz (`id` 1) zaktualizowany, bez drugiej wersji; strona „Profil” pokazuje nowe wartości, preferencje agenta bez zmian |

Dodatkowo, według testów w przeglądarce, przeszły: praca rozmów w tle (odpowiedź dokańcza się po zmianie rozmowy i po F5, Stop z bazy, status „⏳ agent pracuje…” w historii), sortowanie historii po ostatniej wiadomości, kilka rozmów naraz bez mieszania wiadomości.

## Co wyszło w testach i co poprawiłem

| Problem znaleziony w trakcie | Poprawka |
|---|---|
| Tabele `conversations` i `messages` istniały już z `id` typu bigint, a aplikacja używa uuid (zapis kończył się błędem, nic nie wracało po F5) | jeden skrypt SQL przebudowujący tabele (RLS włączony, bez polityk, uprawnienia dla `service_role`) |
| Pełny dysk zepsuł serwer dev (awaria Turbopack, `500` przy pierwszym pytaniu) | restart na czystym cache; błędy niekrytyczne (tytuł, stan pracy w tle) logowane jako `warn`, bez czerwonej nakładki |
| Brak sieci: strona wisiała 38 s, a komunikat „sprawdź klucz” wprowadzał w błąd | limit 8 s na zapytania do bazy, komunikat w czacie o braku połączenia z bazą, komunikat o internecie zamiast o kluczu przy błędzie połączenia z OpenRouter |
| Wartość w złym kształcie (np. poziom absurdu jako tekst) znikała ze strony „Profil”, choć została w bazie | strona pokazuje ją jako tekst, a tekst z liczbą jest naprawiany; do instrukcji agenta trafia tylko poprawna liczba |
| Agent w potwierdzeniu zapisu pominął imię | instrukcja: wymień wszystko, co zapisałeś, także imię |
| Agent powtórzył hasło w odmowie zapisu | instrukcja: nie powtarzaj samej wartości (hasła, PIN-u, numeru) |
| Agent mógłby zapisać imię dwa razy (kolumna `name` i fakt w `preferences`) | serwer odrzuca fakty o nazwach typu `imie` i `jak_sie_zwracac`; imię ma jedno miejsce |
| Strony miały różne nagłówki (Historia i Profil bez nawigacji) | jeden wspólny pasek: Czat · Historia · Profil · motyw · Wyloguj; „Nowa rozmowa ✨” w rzędzie zakładek czatu i nad listą historii |

## Znane ograniczenia

- Samo hasło nie trafia do profilu, ale zdanie użytkownika zapisuje się w historii rozmowy (`messages`), jak każda wiadomość. Maskowanie wiadomości z danymi wrażliwymi przed zapisem można dodać później.
- Profil to jeden wiersz (aplikacja ma jednego właściciela); zapisy do profilu idą po kolei w pamięci jednej instancji serwera, co wystarcza dla jednego użytkownika.
- Wynik pracy w tle jest ograniczony limitem czasu funkcji na hostingu (60 s na zadanie).

## Testy automatyczne

**250 / 250 przechodzi** (`node --test tests/*.test.ts`), `npm run build` i kontrola typów bez błędów. Testy bazy działają na atrapie Supabase (`tests/fake-db.ts`), która pilnuje unikalnego numeru wiadomości, klucza obcego i atomowego zapisu.

| Plik | Co sprawdza |
|---|---|
| `tests/conversations.test.ts`, `tests/history.test.ts` | treść zapisu (obrazy jako „[obraz]”), kolejność po F5, brak duplikatów przy równoległych zapisach, osobne rozmowy, lista i sortowanie |
| `tests/history-management.test.ts` | tytuły od modelu (czyszczenie, ręczna nazwa wygrywa), zmiana nazwy, usuwanie razem z wiadomościami |
| `tests/background-runs.test.ts` | znacznik „pracuje”, Stop przez bazę, zawieszone prace, widok rozmowy w trakcie odpowiedzi |
| `tests/profile.test.ts`, `tests/profile-memory.test.ts` | jeden wiersz, scalanie faktów, filtr danych wrażliwych, narzędzie `zapiszProfil`, instrukcje agenta |
| `tests/profile-management.test.ts`, `tests/profile-preferences.test.ts` | usuwanie i czyszczenie profilu, jedna wersja imienia, dopytywanie o brakujące preferencje, wiersze strony `/profile` |
| `tests/site-nav.test.ts`, `tests/greeting.test.ts` | wspólna nawigacja na wszystkich stronach, powitanie po imieniu |

## Krótki opis zmian (do oddania)

- **Rozmowy w Supabase:** tabele `conversations` i `messages`; zapis jednym zapytaniem po zakończeniu odpowiedzi; po F5 wraca ostatnia rozmowa; „Nowa rozmowa” zaczyna pustą i nie kasuje starej.
- **Historia:** `/history` z tytułami od modelu, datą i liczbą wiadomości, sortowaniem po ostatniej wiadomości; otwieranie rozmowy, zmiana nazwy, usuwanie z potwierdzeniem; praca rozmów w tle z przyciskiem Stop.
- **Profil i preferencje:** tabela `user_profiles` (`name` text, `preferences` jsonb), narzędzie `zapiszProfil` (imię, miasto, ulubione jedzenie i preferencje agenta; nowy fakt nie kasuje starych), filtr danych wrażliwych, wczytywanie profilu przed każdą odpowiedzią, dopytywanie o brakujące preferencje, strona `/profile`, powitanie po imieniu.
- **Wygląd:** jednolita nawigacja na wszystkich stronach, koszty w $ i ¢ oraz symbol tokenów ⬡, nagłówek „Agent”.
