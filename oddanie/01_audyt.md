# 01. Audyt przed oddaniem projektu końcowego

Data audytu: 15.12.2026 · stan kodu: `main` = `laba_project/main` = commit `a70dc96` · projekt: Agent (szkice odpowiedzi dla małej firmy usługowej, `PRODUKT.md`).

**Co sprawdziłem:** kod (agent, RAG, limity, logowanie), `baza.sql`, `.gitignore`, `.env.example`, historię git (219 commitów, wszystkie gałęzie), `npm test`, `tsc --noEmit`, trzy zapytania bez logowania do działającej aplikacji.
**Czego NIE sprawdziłem:** zalogowanej aplikacji online (nie mam konta), ustawień Supabase (polityki RLS, rejestracja) i Vercel (wartości zmiennych), `npm run build`, pliku `.env.local` (nie czytałem go). Takie punkty są niżej oznaczone „niesprawdzone”.
Punkty w tabeli to **moje szacunki**, nie ocena prowadzącego.

## Wynik w skrócie

Kod agenta jest mocny (narzędzia, pamięć i RAG w jednym przebiegu, limity, RLS po stronie bazy). **Największe braki są w oddaniu, nie w kodzie:** brak `README.md`, niepełny schemat bazy, brak karty feedbacku, prezentacji i poprawki po feedbacku. Szacunek teraz: **ok. 33–38 z 60 pkt**. Po uzupełnieniu koniecznych braków: **ok. 52–57 pkt**.

## Tabela kryteriów

| Kryterium (max) | Stan | Dowód (plik:linia / sposób sprawdzenia) | Co poprawić | Szac. pkt |
|---|---|---|---|---|
| **1. Demo online i własna misja (15)** | spełnione w kodzie; **zalogowane demo niesprawdzone** | Misja: `PRODUKT.md` (szkic odpowiedzi ze źródłem i listą „Do sprawdzenia”). Aplikacja online `https://laba-project-gamma.vercel.app` odpowiada 200 (sprawdziłem `curl`). `/api/agent` bez logowania → 401, `/briefings` → przekierowanie 307. Sprawdzenie: zalogować się i wysłać „Proszę o ofertę dla 8 osób.” | Przejść cały scenariusz zalogowany na wersji online (krok 3) i zrobić zrzuty. Misja w jednym zdaniu w README i na slajdzie 1. | 12–14 |
| **2. Narzędzia + pamięć + RAG w jednym procesie (15)** | spełnione w kodzie; **przebieg na żywo niesprawdzony** | Jedno `streamText` w `app/api/agent/route.ts`: pamięć = `loadProfile` (l. 206) wstrzyknięty do instrukcji + narzędzia `notatki`/`zapiszProfil` (l. 247–248); RAG = `searchKnowledge` (l. 249, `lib/knowledge-tool.ts`, próg 0,50 w `lib/knowledge-config.ts`); narzędzie liczące = `policzCene` (l. 253); wszystko pod wspólnym budżetem `createTaskBudget` (l. 232). Instrukcja każe wołać je razem (`lib/chat-instructions.ts`: „Wycena”, „Oferty z terminem”). Testy z atrapami: `tests/agent-scenario-offer.test.ts`, `tests/knowledge-tool.test.ts`, `tests/profile-memory.test.ts`. | Brakuje **jednego udokumentowanego scenariusza na żywo**, w którym w jednej odpowiedzi widać: preferencję z pamięci + fragment z bazy wiedzy + wynik narzędzia. Zaprojektuję go w kroku 3. Uczciwie opisać ograniczenie: pamięć to profil i notatki, nie pamięć semantyczna. | 12–14 |
| **3a. Logowanie (część z 10)** | spełnione | `requireSession()` na początku każdego endpointu (`route.ts` l. 65); sesja z podpisanego tokenu (`lib/auth/user.ts`); online: `POST /api/agent` bez sesji → 401, `GET /api/knowledge/search` → 401. Blokada kont i limit prób logowania (`lib/login-limit.ts`, testy `auth*.test.ts`). | Nic. Do wspomnienia w prezentacji: limit prób logowania jest w pamięci procesu (zna to `AUDYT_BEZPIECZENSTWA.md` #11). | 3 |
| **3b. Izolacja danych (część z 10)** | **częściowo** | Notatki, profil, rozmowy, misje: klient zalogowanej osoby `getUserDb()` (`lib/auth/user-db.ts`), `user_id` wpisuje baza (`default auth.uid()`), nie kod; polityka RLS dla `notes` jest w `baza.sql`. Test kodu: `tests/data-isolation.test.ts` (6 testów, na atrapie bazy). Cudze id rozmowy → 404 (`route.ts` l. 157). | **W repozytorium nie ma polityk RLS dla `conversations`, `messages`, `user_profiles`, `mission_runs`** (`grep` po repo: brak). Testy używają atrapy, nie prawdziwej bazy. Trzeba: (a) dodać polityki do schematu, (b) wykonać test dwóch kont na żywo (krok 3). Baza wiedzy jest **wspólna dla firmy z założenia** (czytana kluczem secret, zapis tylko admin: `requireAdmin` w `app/api/knowledge/*`), to trzeba nazwać decyzją, nie wadą. | 3 |
| **3c. Kontrola kosztów (część z 10)** | spełnione, z zastrzeżeniami | Na osobę: limit wywołań na godzinę i tokenów na dzień (`lib/rate-limit.ts`; domyślnie 50/h i 10 000 tokenów; `RATE_LIMIT_PER_HOUR`, `DAILY_TOKEN_LIMIT`). Na zadanie: 6 kroków, 16 wywołań narzędzi, 60 s (`lib/chat-instructions.ts`, `lib/agent-limits.ts`). Koszt odpowiedzi w zł pokazany użytkownikowi (`lib/cost.ts`). Panel admina z tokenami i kosztami. Testy: `tests/rate-limit.test.ts`, `tests/agent-limits.test.ts`. | Zastrzeżenia: (1) dzienny limit sprawdzany **przed** odpowiedzią, więc jedna odpowiedź może go przekroczyć (`AUDYT_BEZPIECZENSTWA.md` #4–5); `streamText` nie ma `maxOutputTokens`; (2) brak limitu w dolarach / globalnego budżetu; (3) **nie znam wartości `DAILY_TOKEN_LIMIT` na Vercelu**, a przy 10 000 domyślnych jedna odpowiedź z narzędziami może zużyć większość dnia (dashboard: 254 tys. tokenów w 30 dni na 2 aktywnych osoby). Test „przekroczenie limitu” w kroku 3. | 3–4 |
| **4. Repo bez sekretów + instrukcja odtworzenia (5)** | sekrety: **spełnione**; instrukcja: **brak** | Sekrety: `.env*.local` w `.gitignore` (l. 9, `git check-ignore` potwierdza `.env.local`); w drzewie i w całej historii (219 commitów) szukałem wzorców kluczy OpenRouter, Supabase secret i JWT: **0 trafień**; do repo trafił tylko `.env.example`. Instrukcja: **nie ma `README.md`**; `baza.sql` ma 4 z 10 tabel; `.env.example` nie zawiera `OPENROUTER_EMBEDDING_MODEL` ani `APP_URL`, których używa kod. `npm test`: 767/767 przechodzi, `tsc`: 0 błędów (build nie uruchamiany). | README (opis, misja, wymagania, instalacja, zmienne, uruchomienie, wdrożenie), pełny `schema.sql`, uzupełniony `.env.example`. Sprawdzić „od zera” w czystym katalogu. | 2 teraz → 5 |
| **5. Prezentacja decyzji, ograniczeń i testów (5)** | **brak** | W `docs/prezentacja-scenariusz.md` jest scenariusz z poprzedniej lekcji (5 min, inny układ), nie ma pliku `.pptx`. | Zbudować `oddanie/prezentacja.pptx` (9 slajdów) i `05_scenariusz.md` w kroku 5. Można użyć materiału z `docs/audyt-inwestorski.md` (ograniczenia). | 0–1 teraz → 4–5 |
| **6. Karta wzajemnego feedbacku (5)** | **brak** | Pliku nie ma. | `03_karta_feedbacku.md` (szablon w obie strony) w kroku 4; treść partnera dopiero po jego wypełnieniu. | 0 → 4–5 |
| **7. Poprawka z ponownym testem i wdrożeniem (5)** | **brak** (zależy od feedbacku) | Nie ma zgłoszonego błędu od partnera. Wcześniejsze poprawki z lekcji 2–11 są udokumentowane w `docs/`, ale to inne zadania. | Po feedbacku: wybrać jeden błąd, naprawić, przetestować, wdrożyć, opisać w `04_opis_poprawki.md`. | 0 → 4–5 |
| **Razem (60)** | | | | **ok. 33–38 teraz → ok. 52–57** |

## Sprawdzenia, o które prosiłeś (krótko)

| Pytanie | Odpowiedź | Dowód |
|---|---|---|
| Narzędzia, pamięć, RAG w jednym przebiegu? | Tak, w kodzie. Na żywo niesprawdzone. | `app/api/agent/route.ts` l. 206, 232, 247–253 |
| Izolacja wymuszona po stronie serwera/bazy? | Tak dla notatek, profilu, rozmów (klient użytkownika + RLS). Polityki poza `notes` nie są w repo. Baza wiedzy wspólna z założenia. | `lib/auth/user-db.ts`, `baza.sql`, `tests/data-isolation.test.ts` |
| Realne limity kosztów? | Tak: wywołania/h, tokeny/dzień, kroki, narzędzia, czas. Brak limitu w dolarach i limitu pojedynczej odpowiedzi. | `lib/rate-limit.ts`, `lib/agent-limits.ts` |
| Sekrety w kodzie lub historii? `.env` w `.gitignore`? | Nie znalazłem; `.env.local` ignorowany. | `git log --all -G<wzorce>`, `.gitignore` l. 9 |
| Uruchomienie od zera według instrukcji? | **Nie da się**: brak README i niepełny schemat. | brak `README.md`; `baza.sql` |

## Braki: najprostsza wersja, punkty, nakład, ryzyko, koszty

### A. Konieczne do oddania

| # | Brak | Najprostsza wersja | Punkty | Nakład | Ryzyko dla działającego | Koszt / nowe usługi |
|---|---|---|---|---|---|---|
| A1 | `README.md` + uzupełniony `.env.example` | README po polsku wg Twojej listy; dopisać `OPENROUTER_EMBEDDING_MODEL`, `APP_URL` (bez wartości) | 3 (kryt. 4) | mały | zerowe (tylko pliki tekstowe) | brak |
| A2 | Pełny `schema.sql` (10 tabel, rozszerzenie `vector`, `match_chunks`, polityki RLS, magazyn `avatars`) | Wyeksportować definicje z Twojego Supabase (SQL editor) albo odtworzyć z kodu i `docs/zadanie-domowe-6.md` i oznaczyć niepewne miejsca | 2 (kryt. 4) + 1–2 (kryt. 3b) | średni | zerowe dla aplikacji (plik nie jest uruchamiany na produkcji) | brak |
| A3 | `02_testy.md` z testami na żywo (misja, RAG tak/nie, dwa konta, limit, bez logowania) | Część wykonuję sam (bez logowania, kod, `npm test`); część robisz Ty, krok po kroku, po jednym teście | pośrednio 2, 3, 4 | średni | niskie (testy tylko czytają; limit zużywa trochę tokenów) | małe zużycie tokenów OpenRouter; **potrzebne dwa konta testowe** |
| A4 | `03_karta_feedbacku.md` | Szablon: co partner testował, co działało, co nie, co zmienić; to samo dla jego projektu | 5 (kryt. 6) | mały | zerowe | brak |
| A5 | Poprawka po feedbacku + `04_opis_poprawki.md` | Jeden błąd z karty, test, wdrożenie przez push na `main` (Vercel) | 5 (kryt. 7) | mały–średni (zależy od błędu) | średnie (zmiana w działającym kodzie; mitygacja: test przed i po, osobny commit) | brak |
| A6 | `prezentacja.pptx` (9 slajdów) + `05_scenariusz.md` | Slajdy wg Twojej listy, prawdziwe zrzuty z testów, notatki mówione | 4–5 (kryt. 5) | średni–duży | zerowe | brak |

### B. Warte dodania (małe, tanie, podnoszą pewność punktów)

| # | Brak | Najprostsza wersja | Punkty | Nakład | Ryzyko | Koszt |
|---|---|---|---|---|---|---|
| B1 | Limit długości pojedynczej odpowiedzi | `maxOutputTokens` w `streamText` (jedna linijka, `route.ts`), test w `tests/agent-limits.test.ts` | +1 (kryt. 3c) | mały | niskie: zbyt niski limit ucina odpowiedzi; sprawdzić na scenariuszach | brak |
| B2 | Sprawdzenie `DAILY_TOKEN_LIMIT` / `RATE_LIMIT_PER_HOUR` na Vercelu | Odczytać **nazwy i liczby** (nie sekrety) i ustawić rozsądną wartość pod demo | zabezpiecza 3c i demo | mały | niskie | brak |
| B3 | Skrypt testu dwóch kont na prawdziwej bazie | Mały skrypt: konto A zapisuje notatkę, konto B jej nie widzi (te same zapytania, inny token) | +1 (kryt. 3b) | średni | zerowe (osobny skrypt) | brak; wymaga kont testowych |
| B4 | `.claude/` i stray `outputs/`, `docs/audyt-inwestorski.md` | Dodać `.claude/` i `outputs/` do `.gitignore` albo zdecydować, co commitować, żeby repo wyglądało czysto | porządek (kryt. 4) | mały | zerowe | brak |

### C. Do pominięcia przed oddaniem (nie wpływa na ocenę ani misję)

Wątki z `AUDYT_BEZPIECZENSTWA.md` #6, #9–#24 (minimalizacja danych webhooka, logi błędów, współdzielony licznik prób logowania, limit podróży, itd.). Ich uczciwe wymienienie jako „ograniczenia” na slajdzie 9 wystarczy.

### D. Do dalszego rozwoju (zapisać, nie robić)

Osobna baza wiedzy dla każdej firmy (wielu najemców), skrzynka e-mail zamiast wklejania, pamięć semantyczna, globalny budżet w dolarach z alertem, współdzielony licznik prób logowania, potwierdzenie zapisu notatki/profilu w interfejsie (`AUDYT_BEZPIECZENSTWA.md` #7).

## Pytania (max 7)

1. **Termin** oddania i dzień prezentacji?
2. **Link do aplikacji**: oddajemy `https://laba-project-gamma.vercel.app` i repozytorium `KubAI8/laba_project`? Czy repozytorium jest publiczne (prowadzący musi je otworzyć)?
3. **Limit czasu prezentacji**: ile minut (poprzednio 5)? Od tego zależy, czy zostajemy przy 9 slajdach.
4. **Feedback partnera**: kto to jest, kiedy i w jakiej formie dostaniesz jego uwagi (spotkanie, wklejony tekst)? Czy Ty też oceniasz jego projekt?
5. **Dwa konta testowe** (A i B) na wersji online: założysz je Ty? Czy rejestracja nowych kont jest otwarta, czy tylko dla Twojego zespołu (to też pytanie z `AUDYT_BEZPIECZENSTWA.md` #2)?
6. **Schemat bazy**: wolisz wyeksportować definicje tabel i polityk z Supabase (SQL editor, kopiujesz wynik, bez kluczy), czy mam je odtworzyć z kodu i oznaczyć niepewne miejsca?
7. **Wartości limitów na Vercelu**: ile ustawiono dla `DAILY_TOKEN_LIMIT` i `RATE_LIMIT_PER_HOUR`? (liczby, nie klucze)

## Proponowana kolejność prac

1. **Stan wyjściowy w git**: `main` jest czysty i zgodny z `laba_project/main` (a70dc96). Zapisanie nieśledzonych dokumentów (`oddanie/`, `docs/audyt-inwestorski.md`) to osobny commit, tylko za Twoją zgodą. Bez zmian w kodzie.
2. **A1**: README + `.env.example` (najtaniej, od razu +3 pkt).
3. **A2**: `schema.sql` (po Twojej odpowiedzi na pytanie 6), sprawdzenie „od zera”.
4. **B2, B1**: limity: sprawdzić wartości na Vercelu, ewentualnie `maxOutputTokens` (jedyna zmiana w kodzie agenta; przed nią test i commit).
5. **A3**: `02_testy.md` i wykonanie testów razem, po jednym (zalogowana misja, RAG tak/nie, dwa konta, limit, bez logowania).
6. **A4**: karta feedbacku; **stop do wklejenia feedbacku partnera**.
7. **A5**: wybór błędu, poprawka, ponowny test, wdrożenie, `04_opis_poprawki.md`.
8. **A6**: prezentacja i scenariusz (zrzuty z kroku 5 i 7).
9. Krok 6: kontrola i powtórzenie tabeli.

Nic nie zmieniłem w kodzie ani w repozytorium; jedyny nowy plik to ten dokument.

---

# Kontrola końcowa (15.12.2026, ok. 17:10)

Zmiany od audytu: README i `.env.example`, `schema.sql` z eksportu bazy, testy na żywo (`02_testy.md`), poprawka netto/VAT (commit `5e1251e`, wdrożona i ponownie przetestowana), `03_karta_feedbacku.md`, `04_opis_poprawki.md`, `prezentacja.pptx` (9 slajdów), `05_scenariusz.md`. Szacunki punktów nadal są moje.

| Kryterium (max) | Stan | Dowód | Co jeszcze | Szac. pkt |
|---|---|---|---|---|
| 1. Demo online i misja (15) | spełnione | https://agentnova.pl działa; testy 1–8 na koncie zalogowanym (`02_testy.md`), zrzuty w `oddanie/zrzuty/` | przećwiczyć demo przed prezentacją | 13–15 |
| 2. Narzędzia + pamięć + RAG (15) | spełnione, z zastrzeżeniem | test 3 i 6: karty „baza wiedzy ×2 + zacheta → policzCene”, zapis profilu do pamięci; kod: `app/api/agent/route.ts` | persona z pamięci nie jest widoczna w szkicu dla klienta; pamięć widać tylko jako zapis profilu | 12–14 |
| 3. Logowanie, izolacja, koszty (10) | spełnione | test 1 (dwa konta), test 2 (SQL jako B), test 8 (401 na endpointach), test 7 (limit zadania), 14 testów limitów | limitu godzinowego i dziennego nie wyczerpano na żywo; brak bucketu `avatars` w Storage | 8–9 |
| 4. Repo bez sekretów i instrukcja (5) | spełnione, niesprawdzone od zera | 0 trafień wzorców kluczy w drzewie i historii; `README.md`, `.env.example`, `schema.sql` | uruchomienie na czystym projekcie Supabase nie było sprawdzone | 4–5 |
| 5. Prezentacja (5) | gotowa, nieprzećwiczona | `prezentacja.pptx` (9 slajdów, 16:9, notatki), `05_scenariusz.md` | podgląd robiłem w Quick Look (Calibri i Cambria zastąpione), więc trzeba otworzyć plik w PowerPoint lub Keynote i sprawdzić; przećwiczyć na czas | 4 |
| 6. Karta feedbacku (5) | **szablon, bez wypełnienia** | `03_karta_feedbacku.md` | brak partnera: wymaga wypełnienia przez drugą osobę ([DO UZUPEŁNIENIA]) | 0–1 |
| 7. Poprawka z ponownym testem i wdrożeniem (5) | spełnione, własna | `04_opis_poprawki.md`, commit `5e1251e`, test 6 | nie pochodzi z feedbacku partnera; opisana uczciwie | 3–5 |
| **Razem (60)** | | | | **ok. 44–51** |

## Co jeszcze blokuje oddanie lub obniża wynik

1. **Karta feedbacku (do 5 pkt):** potrzebna choćby jedna osoba, która w 15 minut przejdzie 3 zadania z karty i ją wypełni; Ty wypełniasz część 2 dla jej projektu. Bez tego kryterium 6 zostaje puste.
2. **Nieoddane pliki:** `oddanie/` (testy, karta, opis poprawki, scenariusz, prezentacja, zrzuty) są tylko lokalnie. Do oddania link do repozytorium (po pushu) i pliki.
3. **Sprawdzenie pliku `.pptx` w PowerPoint lub Keynote** (nie miałem tych programów do podglądu).
4. **Do potwierdzenia przez Ciebie:** wartość `DAILY_TOKEN_LIMIT` na Vercelu (dokument o rowerach usunięty wg Ciebie; podwójna notatka „4711” wyjaśniona: wysłana dwa razy, nie jest błędem).
5. **Znane, nienaprawione:** persona w szkicu; brak bucketu `avatars`; baza wiedzy w Supabase różni się od `docs/baza-wiedzy/`.
6. **Nie dodawałem już nowych funkcji.** Zostały tylko poprawki i dokumenty.

---

## Aktualizacja po audycie prezentacji (15.12.2026, po 17:50)

Źródło: `07_audyt_prezentacji.md`. Zmiany: slajdy 2, 5, 6, 7, 8, 9 (pptx i tekst mówiony), `02_testy.md` (test 8: 20 tras po ponownym sprawdzeniu, test 9: dowód z 11.12), `05_scenariusz.md` (krok z kontem A→B, 10 pytań, linki do Canvy), trzy poprawki agenta opisane w `04_opis_poprawki.md` (dziś 779/779 testów, wersja online ma dwie pierwsze; trzecia czeka na wdrożenie i test).

Co w audycie się zmieniło lub okazało nieścisłe: (1) „308 zamiast 401” wynikało z adresu `http://`, `www.` albo ze znaku `/` na końcu; na `https://agentnova.pl` wszystkie 20 tras zwraca 401; (2) „lokalny `main` 2 commity przed” dotyczyło `0cf28e4` i `42a43d0`, które są już wypchnięte; dziś przed zdalnym są inne dwa commity; (3) limity na osobę zostały sprawdzone na żywo 11.12 (dowód w `docs/`), więc „nie sprawdzono” dotyczy tylko dzisiejszego powtórzenia; (4) liczba testów to dziś 779, nie 771.
Czego nie zmieniłem, bo wymaga Ciebie: wartość `DAILY_TOKEN_LIMIT` i zużycie konta A na Vercelu, udostępnianie repozytorium i projektu Canva, plan B w postaci nagrania ekranu i PDF z Canvy.
