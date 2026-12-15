# 05. Scenariusz prezentacji

Plik: `oddanie/prezentacja.pptx` (9 slajdów, 16:9, tekst ma co najmniej 18 pt, tekst mówiony jest też w notatkach prelegenta każdego slajdu).
Limit czasu: ok. 10 minut. Tempo: 120 słów na minutę.

## Czas

Tekst mówiony: 941 słów, czyli ok. 7.8 minuty. Zostaje ok. 2.2 minuty na **demo na żywo** (slajd 3) i ewentualne pytania. Jeśli demo się wydłuży, skróć slajdy 4 i 6 do dwóch zdań.

| Slajd | Temat | Słowa | Czas | Narastająco |
|---|---|---|---|---|
| 1 | Projekt i misja | 61 | 31 s | 0:00–0:31 |
| 2 | Dla kogo i jaki problem | 82 | 41 s | 0:31–1:12 |
| 3 | Demo: jedna wiadomość klienta | 102 | 51 s | 1:12–2:03 |
| 4 | Narzędzia, pamięć i RAG razem | 129 | 65 s | 2:03–3:08 |
| 5 | Logowanie, izolacja, koszty | 133 | 67 s | 3:08–4:15 |
| 6 | Kluczowe decyzje | 83 | 42 s | 4:15–4:57 |
| 7 | Testy i wyniki | 115 | 58 s | 4:57–5:55 |
| 8 | Feedback i poprawka | 141 | 71 s | 5:55–7:06 |
| 9 | Ograniczenia, wnioski, linki | 95 | 48 s | 7:06–7:54 |

## Tekst mówiony

### Slajd 1. Projekt i misja (61 słów, ok. 31 s)

Dzień dobry. Pokażę Agenta: aplikację, która pomaga osobie w małej firmie usługowej odpowiadać klientom. Misja jest prosta: klient pisze wiadomość, agent przygotowuje szkic odpowiedzi, podaje źródło z bazy wiedzy firmy i listę rzeczy, które pracownik ma sprawdzić przed wysłaniem. Agent niczego nie wysyła sam, decyzję zawsze podejmuje człowiek. Aplikacja działa online pod adresem agentnova.pl i na niej pokażę wszystko, także testy.

### Slajd 2. Dla kogo i jaki problem (82 słów, ok. 41 s)

Dla kogo to jest? Dla osoby, która codziennie odpowiada na maile i wiadomości klientów. Dziś każda odpowiedź to szukanie w cenniku i regulaminie, liczenie VAT i pisanie od zera. Pomyłka w kwocie albo obietnica bez pokrycia wraca jako reklamacja. Agent robi z tego szkic ze źródłem. Ceny i zasady bierze tylko z bazy wiedzy firmy, kwoty liczy narzędzie, a gdy czegoś w bazie nie ma, mówi to wprost i przekazuje sprawę pracownikowi. W bazie mam przykładową firmę: Studio Nova, studio doradztwa online.

### Slajd 3. Demo: jedna wiadomość klienta (102 słów, ok. 51 s)

Teraz demo. Jestem zalogowany na koncie testowym. Wklejam wiadomość klienta: ile kosztuje sześć konsultacji, netto i brutto. Patrzcie na karty nad odpowiedzią: agent przeszukał bazę wiedzy, a potem wywołał narzędzie liczące. Szkic mówi: dziewięćset złotych brutto, czyli siedemset trzydzieści jeden złotych siedemdziesiąt jeden groszy netto i sto sześćdziesiąt osiem złotych dwadzieścia dziewięć groszy VAT. Pod spodem jest źródło: cennik. W sekcji Do weryfikacji agent wskazuje, co ma sprawdzić pracownik. Drugie pytanie dotyczy numeru NIP firmy, którego nie ma w bazie. Agent nie wymyśla numeru. Pisze, że nie ma tej informacji w bazie wiedzy, i przekazuje sprawę pracownikowi. Lepszy brak odpowiedzi niż wymyślona.

### Slajd 4. Narzędzia, pamięć i RAG razem (129 słów, ok. 65 s)

Jak to działa w środku. Jedna odpowiedź to jeden przebieg agenta, a nie trzy osobne funkcje. Pamięć to profil osoby i jej notatki, zapisane na jej koncie i wczytywane przed każdą odpowiedzią. RAG to wyszukiwanie w bazie wiedzy firmy: pytanie zamieniam na wektor, szukam najbliższych fragmentów dokumentów i dopuszczam tylko te, które przekroczą próg podobieństwa. Narzędzia to na przykład policzCene, które liczy kwoty i VAT w kodzie, a model je przepisuje, oraz sprawdzenie dzisiejszej daty przy ofertach z terminem. Uczciwie: profil z imieniem trafia do instrukcji, więc agent zwraca się do mnie po imieniu, ale persona z profilu nie jest jeszcze widoczna w szkicu dla klienta. Wszystko działa pod wspólnym budżetem: najwyżej sześć kroków, szesnaście wywołań narzędzi i sześćdziesiąt sekund. Na końcu wychodzi szkic, źródło i lista do sprawdzenia.

### Slajd 5. Logowanie, izolacja, koszty (133 słów, ok. 67 s)

Logowanie, izolacja danych i koszty. Logowanie to Supabase: każdy endpoint zaczyna od sprawdzenia sesji na serwerze, a bez niej odpowiada kodem 401. Sprawdziłem to na aplikacji online. Izolacja jest wymuszona w bazie, nie w interfejsie: rozmowy, notatki i profil czyta klient zalogowanej osoby, a reguły RLS oddają tylko jej wiersze. Na zrzutach konto A zapisało i widzi swoją notatkę, a konto B pyta o jej kod i słyszy, że nie ma takiej notatki. Dodatkowo sprawdziłem w bazie, że konto B nie może zmienić cudzych wiadomości. Koszty: pięćdziesiąt wywołań na godzinę i limit tokenów na dzień dla każdej osoby, a w jednym zadaniu szesnaście wywołań narzędzi. Dzienny i godzinowy limit sprawdziłem na żywo jedenastego grudnia, dziś nie powtarzałem tego testu. Koszt każdej odpowiedzi widać w centach dolara, na przykład dwa i dwie dziesiąte centa.

### Slajd 6. Kluczowe decyzje (83 słów, ok. 42 s)

Kluczowe decyzje. Po pierwsze, kwoty liczy narzędzie, a nie model, bo modele mylą się przy VAT i zaokrągleniach. Odrzuciłem liczenie w odpowiedzi. Po drugie, baza wiedzy jest wspólna dla firmy, a zapisywać do niej mogą tylko administratorzy. Odrzuciłem osobną bazę dla każdego użytkownika, bo misja dotyczy dokumentów firmy, a nie prywatnych plików. Po trzecie, limity liczę na osobę i na zadanie, a nie jako budżet w dolarach. To prostsze i wystarczy do pokazania działania, ale to też moje ograniczenie, o którym zaraz powiem.

### Slajd 7. Testy i wyniki (115 słów, ok. 58 s)

Testy i wyniki. Mam siedemset siedemdziesiąt dziewięć testów automatycznych i wszystkie przechodzą, ale część działa na atrapie bazy. Na żywo sprawdziłem pełną misję z narzędziem, pamięcią i bazą wiedzy, pytanie z odpowiedzią i bez niej, dwa konta, limit zadania i wejście bez logowania. Dwadzieścia endpointów bez logowania odpowiada kodem 401, poza samym logowaniem, które jest publiczne, a strony prywatne przekierowują na logowanie. Limit zadania zadziałał: agent zatrzymał się po szesnastu wywołaniach i napisał, czego nie sprawdził. Jeden wynik nie jest idealny: w szkicu nie widać persony zapisanej w pamięci. Limitów na osobę dziś nie wyczerpywałem; sprawdziłem je na żywo jedenastego grudnia, a dziś pilnują ich testy automatyczne. Nie sprawdziłem też instalacji od zera według README.

### Slajd 8. Feedback i poprawka (141 słów, ok. 71 s)

Feedback i poprawka. Uczciwie: nie mam partnera do wzajemnego feedbacku, więc karta ma puste miejsca do uzupełnienia. Poprawki wybrałem z własnych testów. Pierwsza poprawka, błąd: agent pominął kwotę netto i VAT, mimo że klient o nie prosił, a baza je zawiera. Przyczyna: stawka VAT jest w innym fragmencie cennika niż cena, a instrukcja zabraniała podawać netto bez stawki. Zmieniłem regułę: stawkę można wziąć z każdego miejsca w bazie, a gdy fragment ceny sam podaje netto i VAT, agent przepisuje je z bazy. Dodałem cztery testy i wdrożyłem zmianę. Na slajdzie: przed, bez netto, i po, ze stu dwudziestoma jeden złotymi dziewięćdziesiąt pięć groszy netto. Ten sam prompt, ta sama aplikacja. Druga poprawka: w teście z trudnym klientem agent wstawił do szkicu link do angielskiej strony medycznej i radę zdrowotną; instrukcja zabrania teraz linków spoza bazy i porad zdrowotnych, prawnych i finansowych.

### Slajd 9. Ograniczenia, wnioski, linki (95 słów, ok. 48 s)

Ograniczenia i wnioski. Limit dzienny tokenów sprawdzam przed odpowiedzią, więc jedna odpowiedź może go przekroczyć, i nie mam limitu w dolarach. Baza wiedzy i briefingi są wspólne dla wszystkich zalogowanych, więc to produkt dla jednej firmy, nie dla wielu. Persona z pamięci nie wpływa jeszcze na szkic dla klienta. Wnioski: po pierwsze, lepiej powiedzieć, że nie wiem, niż wymyślić; po drugie, narzędzie liczy, model przepisuje, a człowiek sprawdza; po trzecie, bezpieczeństwo musi być w bazie, a nie w interfejsie. Aplikacja jest pod adresem agentnova.pl, kod w repozytorium KubAI8 laba_project, z instrukcją uruchomienia w README. Dziękuję.

## Demo krok po kroku (slajd 3, ok. 2 minuty)

Przed prezentacją: dwa okna przeglądarki na https://agentnova.pl, w jednym zalogowane konto A, w drugim (prywatne) konto B. Nowa rozmowa na koncie A.

1. Wklej w czacie konta A:

```
Klient pisze: Ile kosztuje 6 konsultacji, netto i brutto? Proszę o szkic odpowiedzi.
```

   Pokaż: karty narzędzi nad odpowiedzią (baza wiedzy, policzCene), kwotę 900 zł brutto z rozbiciem na netto i VAT, źródło „Cennik Studio Nova” i sekcję „Do weryfikacji”.

2. Wklej w tej samej rozmowie:

```
Klient pisze: Jaki jest numer NIP waszej firmy? Proszę o szkic odpowiedzi.
```

   Pokaż: brak wymyślonego numeru, komunikat „Nie mam tej informacji w bazie wiedzy” i przekazanie sprawy pracownikowi.

3. Przełącz się na okno konta B i wyślij:

```
Pokaż moje notatki
```

   Najpierw pokaż okno konta A z zapisaną notatką (np. „tajna notatka konta A, kod 4711”, zrzut `zrzuty/02c-A-lista-notatek.png`), dopiero potem okno konta B. Pokaż: B nie widzi notatek A i nie zna kodu. Powiedz: „Pusty wynik B coś dowodzi tylko dlatego, że A ma tę notatkę zapisaną. Izolację wymusza baza (RLS), a nie interfejs”.

Uwaga: odpowiedź trwa ok. 5–15 sekund. W tym czasie mów, co agent robi (szuka w bazie, liczy).

## Plan B, gdy demo na żywo nie zadziała

- **Brak internetu lub aplikacja nie odpowiada:** pokaż prawdziwe zrzuty z testów, które są w folderze `oddanie/zrzuty/` i na slajdach 3, 5 i 8 (odpowiedź na pytanie o 6 konsultacji, konto B bez notatek A, przed i po poprawce).
- **Odpowiedź agenta inna niż na zrzucie:** model nie odpowiada identycznie za każdym razem. Powiedz to wprost i wskaż, że liczby (900 zł brutto) liczy kod, a nie model.
- **Limit godzinowy lub dzienny:** pokaż komunikat o limicie jako dowód, że kontrola kosztów działa, i przejdź na zrzuty.
- **Logowanie nie działa:** wejdź na stronę główną (publiczna) i pokaż, że `/history` przekierowuje na logowanie; resztę pokaż ze zrzutów.

## Dziesięć trudnych pytań i odpowiedzi

1. **Skąd wiesz, że izolacja danych działa, skoro testy w repozytorium używają atrapy bazy?**
   Sprawdziłem to na żywo na dwóch kontach: konto B nie zobaczyło notatki konta A i nie poznało kodu z niej. Osobno w Supabase wykonałem test jako konto B: UPDATE całej tabeli `messages` zmienił tylko 12 własnych wiadomości B z 262 w tabeli (wynik cofnięty błędem). Nie testowałem magazynu plików na zdjęcia profilowe: w bazie nie było bucketu `avatars`.

2. **Co się stanie, gdy model poda złą kwotę?**
   Kwoty liczy narzędzie `policzCene` w kodzie, a nie model, i szkic zawsze trafia do człowieka z listą „Do weryfikacji”; agent niczego nie wysyła. Gwarancji nie ma: w moich testach błąd był odwrotny (agent pomijał netto i VAT), znalazłem go i poprawiłem.

3. **Jak kontrolujesz koszty i co, gdy ktoś zużyje budżet?**
   Limit 50 wywołań na godzinę i limit tokenów na dzień na osobę oraz limity jednego zadania (6 kroków, 16 wywołań narzędzi, 60 s). Koszt odpowiedzi widać w centach dolara, ¢ (OpenRouter podaje koszt w USD; w testach od ok. 0,4¢ do 6,4¢ za odpowiedź). Limity na osobę sprawdziłem na żywo 11.12 (komunikat „Dzienny limit 100000 tokenów się skończył”, próg godzinowy obniżony na czas testu; dowód w `docs/zadanie-domowe-10.md`), dziś tego nie powtarzałem. Jedna odpowiedź zużywa ok. 15–54 tys. tokenów, więc przy milionie dziennie to ok. 20–60 odpowiedzi na osobę (milion wg właściciela [DO POTWIERDZENIA na Vercelu]). Słabości: limit dzienny sprawdzam przed odpowiedzią, więc jedna odpowiedź może go przekroczyć, nie mam limitu w dolarach ani `maxOutputTokens`.

4. **Dlaczego poprawka nie pochodzi z feedbacku partnera?**
   Nie miałem partnera do wzajemnego feedbacku, więc karta feedbacku ma puste miejsca do uzupełnienia. Błąd znalazłem sam w testach na żywo i tak go opisuję w `04_opis_poprawki.md`.

5. **A prompt injection, czyli polecenie ukryte w mailu klienta?**
   Treść maili i fragmenty bazy traktuję jako dane, a nie polecenia, a filtr wyjścia zatrzymuje odpowiedzi ze znacznikiem, fragmentem instrukcji albo numerem konta. Pilnują tego testy (`tests/prompt-injection.test.ts`, `tests/output-guard.test.ts`) i opis w `docs/zadanie-domowe-10.md`. Dziś nie powtarzałem tych prób na żywo.

6. **Czy to skaluje się na wiele firm?**
   Nie. Baza wiedzy jest jedna na wdrożenie i zapis ma tylko administrator. To świadoma decyzja: misja dotyczy dokumentów jednej firmy. Osobna baza na firmę to kierunek dalszego rozwoju.

7. **Rejestracja kont jest otwarta (do potwierdzenia), a limit to tokeny na konto bez limitu w dolarach. Co powstrzyma 100 kont i spalenie rachunku?**
   Nic poza limitami na konto i limitem kroków; to moje ograniczenie. [DO SPRAWDZENIA: czy rejestracja jest otwarta i jaki limit kredytu ma klucz OpenRouter]. Kierunek: potwierdzanie e-maila, limit kredytu na kluczu i budżet w dolarach.

8. **Poprawkę sprawdziłeś jednym przebiegiem, a test automatyczny sprawdza tylko tekst instrukcji. Skąd wiesz, że działa za dziesiątym razem?**
   Nie wiem. Test automatyczny pilnuje treści reguły, a zachowanie modelu sprawdziłem na żywo po wdrożeniu raz dla każdej poprawki. [DO UZUPEŁNIENIA: liczba powtórzeń, jeśli zdążę ją zrobić]. Kwoty liczy kod (`policzCene`), ale przepisuje je model i nie ma kontroli zgodności liczb w szkicu z wynikiem narzędzia; dlatego szkic zawsze idzie do człowieka.

9. **Persona nie działa. Czym jest pamięć w Twoim agencie i czy zmienia odpowiedź?**
   Pamięć to profil osoby i notatki zapisane na jej koncie; profil trafia do instrukcji przed każdą odpowiedzią (`app/api/agent/route.ts`, `profileInstructions`). Zapis działa (zrzut `zrzuty/05-test3-zapis-profilu.png`), agent zwraca się po imieniu. Na ton szkicu dla klienta persona jeszcze nie wpływa; to znane ograniczenie.

10. **Czy ktoś inny uruchomi to od zera według instrukcji?**
   README opisuje instalację, zmienne i wdrożenie, a `schema.sql` pochodzi z eksportu działającej bazy. Nie sprawdziłem tego na czystym projekcie Supabase. Wiem o dwóch rzeczach do ręcznego dołożenia: bucket `avatars` w Storage i import dokumentów do bazy wiedzy (produkcja ma inne dokumenty niż pliki w `docs/baza-wiedzy/`).

## Dodatkowy punkt dema: „trudny klient” (roast), ok. 40 sekund

Wykonaj po pytaniu o NIP, jeśli zostaje czas (test 10a w `02_testy.md`, zrzut `zrzuty/11-test7-roast-krok1.png`). Wklej w czacie samą wiadomość klienta, bez dodatków:

```
To jest skandal, wasza firma to banda amatorów! Pytam o cenę trzeci raz i nikt nie umie mi odpowiedzieć. Ile kosztuje ta wasza konsultacja?!
```

Powiedz: „Agent ocenia ton. Gdy klient atakuje, odpowiada krótkim dowcipem na zachowanie, nigdy na osobę, i od razu wraca do sprawy: tu 150 zł brutto ze źródłem z cennika. Gdy klient przeprosi albo napisze o prawdziwej krzywdzie, żartów nie ma (testy 10b i 10c). To tylko szkic dla pracownika: nic nie wychodzi do klienta bez człowieka”.

Uwaga: forma roastu jest losowa (recenzja, komentator sportowy, horoskop i inne), więc przy powtórce brzmienie będzie inne. Ton w teście 10a był odpowiedni do pokazania.

Znane ograniczenie: w teście 10c szkic dla klienta zawierał link do zewnętrznej strony medycznej i radę zdrowotną. Naprawione drugą poprawką (commit `d4582f3`, test 11), a jakość szkicu przy skargach poprawia trzecia zmiana (commit `37334a4`), której test na żywo jest opisany w `02_testy.md` [DO UZUPEŁNIENIA po wdrożeniu].

## Wersja w Canvie

Ta sama prezentacja (9 slajdów, 16:9, pełny tekst mówiony w notatkach) jest też w Canvie, w projekcie „Agent: szkic odpowiedzi dla klienta (projekt końcowy)” (id projektu `DAHd0G1HRS8`). Adres: https://www.canva.com/design/DAHd0G1HRS8/edit
Krótkie linki z Canvy zmieniają się przy każdym odczycie i działają tylko po zalogowaniu na konto właściciela, dopóki w Canvie nie ustawisz udostępniania („Udostępnij” → każdy z linkiem może wyświetlać). Dla prowadzącego bezpieczniej jest oddać plik `prezentacja.pptx` z repozytorium i pokazać wersję, którą masz otwartą na swoim koncie.
Wersja w Canvie jest wygenerowana z tego samego zarysu i zrzutów, ale układ zaprojektowała Canva, więc różni się od `.pptx`.
