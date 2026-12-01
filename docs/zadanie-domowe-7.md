# Zadanie domowe 7 — Logowanie i prywatne dane (Supabase Auth: e-mail i Google, izolacja danych przez RLS, personalizacja)

## Linki

- **Kod (GitHub):** https://github.com/KubAI8/laba_project
- **Supabase Auth zamiast wspólnego hasła (konta e-mail, /login, proxy.ts, sesja sprawdzana na serwerze):** https://github.com/KubAI8/laba_project/commit/10d4307
- **Ekran logowania w stylu aplikacji + blokada po 5 błędach:** https://github.com/KubAI8/laba_project/commit/49eecda
- **Blokada odporna na podmianę adresu (X-Forwarded-For) i licznik po e-mailu:** https://github.com/KubAI8/laba_project/commit/7673aba
- **Izolacja danych: rozmowy, wiadomości i profil przez klienta zalogowanej osoby (RLS):** https://github.com/KubAI8/laba_project/commit/2ac101c
- **Personalizacja: „Odprawa załogi” (dwa pytania na start, zapis w profilu):** https://github.com/KubAI8/laba_project/commit/44891ff
- **Logowanie przez Google (PKCE, /auth/google, /auth/callback):** https://github.com/KubAI8/laba_project/commit/ea7defd
- **Imię i avatar z Google w doku, imię do profilu przy logowaniu:** https://github.com/KubAI8/laba_project/commit/192c3dd
- **Profil: zmiana hasła, hasło dla kont Google, własne zdjęcie:** https://github.com/KubAI8/laba_project/commit/9866098
- **Ten dokument w repozytorium:** https://github.com/KubAI8/laba_project/blob/main/docs/zadanie-domowe-7.md
- **Aplikacja (Vercel):** https://laba-project-gamma.vercel.app/ — zmienne: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
  `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `OPENROUTER_EMBEDDING_MODEL`
  (`CHAT_PASSWORD` i `SESSION_SECRET` nie są już potrzebne).

Konta testowe: **A** = `kuba@pm.me` (e-mail i hasło), **B** = `test@pm.me` (e-mail i hasło), **C** = konto Google (Jakub).
Testy w przeglądarce: `localhost:3000` i produkcja na Vercelu, prawdziwa baza Supabase i prawdziwy model (30.11–1.12.2026).

## Zadanie 7 — kryteria i gdzie je widać

| Kryterium | Pkt | Co jest zrobione | Gdzie |
|---|---|---|---|
| Logowanie e-mail/hasło i wylogowanie | 3 | Strona `/login` z zakładkami „Zaloguj się” / „Załóż konto” (hasło min. 8 znaków), komunikaty po polsku w pigułce statusu, blokada po 5 błędnych próbach (1, 3, 5, 10, 15 min) przez serwerowy `/api/auth/login`, wylogowanie w menu ⚙ (sesja kończy się w Supabase, twarde przejście na `/login`, „Wstecz” nie pokazuje danych), zmiana hasła w profilu (z obecnym hasłem) | `app/login/*`, `app/api/auth/login/route.ts`, `lib/login-limit.ts`, `app/actions.ts`, `app/auth-watcher.tsx` |
| Google OAuth z imieniem i avatarem | 3 | Przycisk „Zaloguj przez Google”, start na serwerze (`/auth/google`, PKCE), wymiana kodu (`/auth/callback`), adres powrotu z bieżącego adresu aplikacji (bez `localhost` na sztywno) i tylko ścieżki wewnątrz aplikacji; anulowanie i błąd → `/login` z komunikatem po polsku. W doku chip z **samym imieniem** i **avatarem** z konta Google (pola `full_name`/`avatar_url` sprawdzone w prawdziwych danych konta), bez zdjęcia — kółko z inicjałem; imię z Google zapisuje się w profilu przy pierwszym logowaniu; konto Google może ustawić hasło i wgrać własne zdjęcie | `app/auth/google`, `app/auth/callback`, `lib/auth/display.ts`, `app/site-nav.tsx`, `app/profile/*` |
| Izolacja rozmów potwierdzona testem dwóch kont i RLS | 4 | Rozmowy, wiadomości i profil czyta i zapisuje **klient zalogowanej osoby** (klucz publishable + token z sesji), więc dostępu pilnuje baza (RLS „tylko własne wiersze”); aplikacja nigdy nie zna ani nie wysyła `user_id` (wpisuje go baza). Każdy endpoint najpierw sprawdza sesję (`getClaims`) i bez niej zwraca 401. Test dwóch kont w przeglądarce + dowód skryptem bezpośrednio na bazie: **6/6 bez logowania i 12/12 z kontami A i B** | `lib/auth/user-db.ts`, `lib/auth/user.ts`, polityki RLS w Supabase |
| Personalizacja | 2 | „Odprawa załogi” na pierwszym wejściu: powitanie jednym zdaniem i dwa pytania (rola agenta, poziom absurdu 1–5) z odpowiedziami do kliknięcia i próbką głosu; odpowiedzi w profilu tej osoby, przy kolejnych wejściach agent już nie pyta; agent wita po imieniu i mówi wybraną rolą | `lib/onboarding.ts`, `app/onboarding-card.tsx`, `lib/profile.ts` |

## Praca domowa — test dwóch kont i RLS

**Scenariusz:** dwa konta z jednej aplikacji i jednej bazy. Konto A zakłada rozmowę, konto B próbuje się do niej dostać na wszystkie sposoby —
najpierw przez aplikację (Historia, adres rozmowy, wysłanie wiadomości), potem **z pominięciem aplikacji**, jednorazowym skryptem, który łączy
się z Supabase samym kluczem publishable (tym, który ma każda przeglądarka). Skoro skrypt nie przechodzi przez kod aplikacji, wynik pokazuje,
że danych pilnuje baza (RLS), a nie filtr w kodzie.

### Dwa zdania opisu na czat kursu

> Zamieniłem wspólne hasło na konta Supabase Auth (e-mail i hasło oraz Google z imieniem i avatarem), a rozmowy, wiadomości i profil czyta
> i zapisuje klient zalogowanej osoby, więc dostępu pilnuje baza przez RLS — potwierdziłem to testem dwóch kont i skryptem bezpośrednio na
> bazie (12/12 prób odpartych, w tym dopisanie wiadomości do cudzej rozmowy po dodaniu polityki). Na pierwszym wejściu agent robi krótką
> „odprawę załogi” (rola i poziom absurdu do kliknięcia), zapisuje odpowiedzi w profilu tej osoby i od razu mówi wybranym głosem.

## Wyniki testów w przeglądarce

| # | Test (skrót) | Kryterium | Wynik |
|---|---|---|---|
| 1 | Menu ⚙ na ekranie logowania | 1 | ✅ Motyw i Ruch (wyłączenie animacji), bez „Wyloguj” — jak w reszcie aplikacji |
| 2 | Złe hasło | 1 | ✅ pigułka „△ Dostęp odrzucony”, drżenie pola |
| 3 | 5 błędnych prób | 1 | ✅ pigułka „⊘ Za dużo prób · odczekaj 00:41” z odliczaniem |
| 4 | Logowanie `kuba@pm.me` i wylogowanie | 1 | ✅ czat z kontem w nagłówku; po „⊘ Wyloguj” pigułka „○ Wylogowano · do zobaczenia”, puste pola |
| 5 | Rejestracja | 1 | ✅ za krótkie hasło → komunikat; nowe konto `test2@pm.me` → od razu czat; istniejący adres → „Konto z tym adresem e-mail już istnieje” |
| 6 | Uprawnienia roli `authenticated` (SQL) | 3 | ✅ SELECT, INSERT, UPDATE, DELETE na `conversations`, `messages`, `user_profiles` |
| 7 | Zapis rozmowy (A) | 3 | ✅ `conversations` i oba wiersze `messages` mają `user_id` = UID konta A (`dac77080-…`), aplikacja go nie podawała |
| 8 | Konto B: Historia i profil | 3 | ✅ pusta Historia, profil „Nieznany” — brak rozmów i profilu konta A |
| 9 | Konto B: adres rozmowy A i wysłanie wiadomości | 3 | ✅ pusty czat i „Nie znaleziono tej rozmowy”; w `messages` rozmowy A nadal tylko 2 wiersze |
| 10 | Profil B zapisany osobno | 3 | ✅ w `user_profiles` osobny wiersz „Test Dwa” z innym `user_id` — jeden wiersz na osobę |
| 11 | Odpowiedź w tle po zamknięciu karty | 3 | ✅ pogoda dla 3 miast i 1000 EUR = 4 473,20 PLN zapisane z `user_id` konta A, `running_since` wróciło do `NULL` |
| 12 | „Odprawa załogi” (konto B) | 4 | ✅ powitanie + pytanie 1 z 2, własna rola „pirat statku kosmicznego-księgowy”, poziom 3, próbka głosu, „✓ Zapisano w Twoim profilu” |
| 13 | Agent mówi wybraną rolą | 4 | ✅ „Ahoy, Test Dwa! 🏴‍☠️ Twój kosmiczny kasjer…”, liczby dokładne (1000 USD = 4103,10 PLN = 917,26 EUR) |
| 14 | Logowanie przez Google (C) | 2 | ✅ chip „JAKUB” z avatarem z Google, powitanie „Cześć, Jakub!” (imię z Google zapisane w profilu), wylogowanie → „Wylogowano” |
| 15 | Google na produkcji (sprawdzenie z zewnątrz) | 2 | ✅ start → Supabase z adresem powrotu `https://laba-project-gamma.vercel.app/auth/callback?next=…`, anulowanie → `/login?blad=google-anulowane` |
| 16 | Czat po dodaniu polityk dla `messages` | 3 | ✅ nowa rozmowa zapisana („Gwiezdne testy polityki · 2 wiadomości”, tytuł nadany przez model) — nowa polityka nie blokuje normalnego zapisu |

### Dowód RLS skryptem (z pominięciem aplikacji, sam klucz publishable)

| # | Próba | Wynik |
|---|---|---|
| 1–3 | Bez logowania: odczyt `conversations`, `messages`, `user_profiles` | ✅ 0 wierszy (w `user_profiles` są 3 wiersze) |
| 4–6 | Bez logowania: dodanie rozmowy, rozmowy z cudzym `user_id`, profilu z cudzym `user_id` | ✅ odmowa bazy `42501` (RLS) |
| 7 | A zakłada rozmowę bez `user_id` w zapytaniu | ✅ baza wpisała UID konta A |
| 8 | A dopisuje wiadomość do własnej rozmowy | ✅ zapisano (nowa polityka nie blokuje właściciela) |
| 9–11 | B czyta rozmowę, wiadomości i profil konta A | ✅ 0 wierszy |
| 12–13 | B zmienia tytuł / usuwa rozmowę A | ✅ 0 zmienionych wierszy |
| 14 | B dodaje rozmowę z `user_id` konta A | ✅ odmowa `42501` |
| 15 | B przepisuje swoją rozmowę na konto A | ✅ odmowa `42501` |
| 16 | B dopisuje wiadomość do rozmowy A (przez `conversation_id`) | ✅ odmowa `42501 … messages_insert_only_own_conversation` |
| 17 | A po atakach | ✅ rozmowa i tytuł nietknięte |

**Wynik: 6/6 bez logowania i 12/12 z kontami — „Niepoprawnych: 0”.** Skrypt był jednorazowy i został usunięty.

### Sprawdzenia serwera bez przeglądarki (lokalnie i na produkcji)

- 17 endpointów oraz `/api/profile/password` i `/api/profile/avatar` bez sesji → **401**; zapytania ze zmyślonym ciasteczkiem, JWT `alg=none`,
  JWT podpisanym zgadniętym sekretem i wygasłym tokenem → **401**; strony `/`, `/history`, `/profile`, `/upload`, `/dashboard` → **307** na `/login`;
- obcy adres powrotu (`//evil.pl`, `https://evil.pl`, `javascript:`) nie wychodzi poza aplikację; obcy tekst w `?blad=` nie jest wyświetlany;
- 5. błędne logowanie → **429**, także przy podmianie `X-Forwarded-For` przy każdej próbie.

## Co wyszło w testach i co poprawiłem

| Problem | Poprawka |
|---|---|
| Nowy ekran logowania wyglądał inaczej niż reszta aplikacji (czerwony tekst zamiast pigułek, brak przełącznika ruchu, brak blokady po 5 próbach) | ekran odtworzony z wersji na `main` na mechanizmie Supabase (pigułki, skaner, menu ⚙ z „Ruch”, blokada przez `/api/auth/login`); reguła „najpierw sprawdź `main`” w `CLAUDE.md` |
| Blokadę po 5 próbach dało się ominąć, zmieniając nagłówek `X-Forwarded-For` | adres tylko z nagłówka platformy (`x-vercel-forwarded-for`), drugi licznik po e-mailu, limit rozmiaru mapy liczników |
| Identyfikator rozmowy wymyśla przeglądarka — przy cudzym id wiadomość mogła trafić do cudzej rozmowy | aplikacja sprawdza, czy rozmowa jest widoczna dla zalogowanej osoby (inaczej 404 i brak zapisu) |
| Dowód RLS 10/11: baza przyjmowała wiadomość do cudzej rozmowy przy bezpośrednim zapytaniu | dwie polityki „restrictive” na `messages` (insert/update tylko do własnej rozmowy) → dowód 12/12 |
| Stare wiersze sprzed kolumny `user_id` (`NULL`) są niewidoczne dla wszystkich | zostawione celowo (RLS ich nie pokazuje); dawny profil „Kuba” można przypisać zapytaniem `update … set user_id` |
| Model: chwilowy limit 429 darmowego modelu i raz wypisane wywołanie narzędzia jako tekst | zmiana modelu w `OPENROUTER_MODEL`; ponowna próba dała poprawną odpowiedź |
| Pozostałości nazwy „Studio Nova” (tytuł karty, karty, instrukcje, klucze w przeglądarce) | usunięte z aplikacji i dokumentów bazy wiedzy; test pilnuje, żeby nazwa nie wróciła |

## Konfiguracja w Supabase (zrobiona w panelu)

- Tabele `conversations`, `messages`, `user_profiles`: kolumna `user_id` (domyślnie `auth.uid()`), RLS „tylko własne wiersze”, unikalny `user_id` w profilu;
  dodatkowo polityki `messages_insert_only_own_conversation` i `messages_update_only_own_conversation` (restrictive).
- Authentication → URL Configuration: Site URL `https://laba-project-gamma.vercel.app`, Redirect URLs `http://localhost:3000/**`,
  `https://laba-project-gamma.vercel.app/**`, `https://laba-project-*-kubai8.vercel.app/**`; dostawca Google skonfigurowany w panelu.
- Storage: bucket `avatars` (odczyt publiczny, zapis i usuwanie tylko we własnym folderze) — na własne zdjęcia profilowe.

## Testy automatyczne

**613 / 613 przechodzi** (`node --test tests/*.test.ts`), `npm run build` bez błędów. Nowe i najważniejsze pliki:

| Plik | Co sprawdza |
|---|---|
| `tests/auth.test.ts` | brak wspólnego hasła; każdy z 16 endpointów najpierw sprawdza sesję; jedyny publiczny endpoint to logowanie (z blokadą); strony przekierowują niezalogowanych |
| `tests/auth-flow.test.ts` | bezpieczny adres powrotu, blokada przycisku, wylogowanie (twarde przejście, „Wstecz”, inna karta) |
| `tests/auth-google.test.ts` | start i powrót Google, adres powrotu z bieżącego adresu, komunikaty po polsku, imię i avatar, hasło i zdjęcie w profilu |
| `tests/data-isolation.test.ts` | rozmowy, wiadomości i profil przez klienta użytkownika, baza wiedzy na kluczu secret, brak `user_id` w kodzie, cudze id rozmowy |
| `tests/login-limit.test.ts` | blokada 1–15 min, adres tylko z nagłówka platformy, licznik po e-mailu, limit pamięci |
| `tests/onboarding.test.ts` | odprawa załogi: pytania, próbka głosu, zapis w profilu, brak pytań przy kolejnych wejściach |
| `tests/no-company-name.test.ts` | brak pozostałości „Studio Nova” w kodzie i bazie wiedzy |

## Krótki opis zmian (do oddania)

- **Konta zamiast wspólnego hasła:** Supabase Auth (e-mail i hasło oraz Google). Sesja odświeżana w `proxy.ts`, a tożsamość ustala serwer
  ze zweryfikowanego tokenu (`getClaims`); każdy endpoint bez sesji zwraca 401, a strony przekierowują na `/login` i wracają tam, dokąd szedłeś.
- **Logowanie i wylogowanie:** ekran w stylu aplikacji (pigułki statusu, przełącznik ruchu), komunikaty po polsku, blokada po 5 błędach
  odporna na podmianę adresu, wylogowanie czyszczące widok; w profilu zmiana hasła, hasło dla kont Google i własne zdjęcie.
- **Google:** start i wymiana kodu na serwerze (PKCE), adres powrotu z bieżącego adresu, imię (samo imię) i avatar w doku, imię zapisane
  w profilu przy pierwszym logowaniu, kółko z inicjałem, gdy nie ma zdjęcia.
- **Prywatne dane:** rozmowy, wiadomości i profil przez klienta zalogowanej osoby — dostępu pilnuje baza (RLS); aplikacja nie zna `user_id`.
  Test dwóch kont i dowód skryptem bezpośrednio na bazie: 12/12.
- **Personalizacja:** „Odprawa załogi” na pierwszym wejściu (rola i poziom absurdu, próbka głosu), zapis w profilu, potem agent już nie pyta,
  wita po imieniu i mówi wybraną rolą.
