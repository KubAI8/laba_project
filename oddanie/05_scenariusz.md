# 05. Scenariusz prezentacji: krok po kroku

Jedna sekcja na slajd: **Mów** (najważniejsze myśli), **Zrób** (kroki i prompty), **Plan B**. Limit: 10 minut, plan daje ok. 8:50. Wersja do druku: `scenariusz-prezentacji.pdf` (jedna strona na slajd).
Pełny tekst mówiony (dłuższy) jest w notatkach prelegenta w `prezentacja.pptx` i w Canvie.

## Przed startem

1. **Dwa okna przeglądarki** na https://agentnova.pl: okno **A** zalogowane jako **kuba@pm.me** (właściciel notatki), okno **B** (prywatne) na drugim koncie (inny użytkownik). W A otwórz **nową rozmowę**.
2. **Konto A ma mieć notatkę.** Wklej w A:

```
Pokaż moje notatki
```
   Zobaczysz: Na liście jest „tajna notatka konta A, kod 4711”. Jeśli jej nie ma, wyślij: „Zanotuj: tajna notatka konta A, kod 4711”.
3. **Sprawdź limit.** Jedna odpowiedź zużywa ok. **15–54 tys. tokenów**. Zajrzyj na Vercel (zmienna `DAILY_TOKEN_LIMIT`) i do `/admin/security` (zużycie konta A dziś). Jeśli zostało mało: użyj świeżego konta.
4. **Rozgrzej aplikację:** wyślij w A jedno krótkie „Cześć” (pierwsza odpowiedź po przerwie jest wolniejsza).
5. **Otwórz obok:** prezentację (pptx albo Canva), ten scenariusz i folder `oddanie/zrzuty/` (plan B). Wyłącz powiadomienia.
6. **Limit czasu to 10 minut.** Ten plan daje ok. **8:50**, zostaje ok. 1 minuty zapasu.

## Slajd 1. Projekt i misja (0:00–0:30)

**Na ekranie:** Slajd tytułowy: nazwa projektu i krótka misja.

**Mów:**

- **Agent pomaga osobie w małej firmie usługowej odpowiadać klientom.**
- Klient pisze, agent robi **szkic**, podaje **źródło** z bazy firmy i listę **„Do weryfikacji”**.
- **Niczego nie wysyła sam.** Decyzję zawsze podejmuje człowiek.
- Działa **online: agentnova.pl**. Na niej pokażę wszystko.

**Zrób:**

1. Nic nie klikasz. Mów patrząc na publiczność.


## Slajd 2. Dla kogo i jaki problem (0:30–1:05)

**Na ekranie:** Dwa kafelki: „Dziś” (cennik, regulamin, VAT, pisanie od zera) i „Z agentem” (szkic ze źródłem).

**Mów:**

- **Dla osoby, która codziennie odpowiada klientom.**
- Dziś: cennik, regulamin, VAT, pisanie od zera. **Pomyłka w kwocie wraca jako reklamacja.**
- Agent bierze ceny i zasady **tylko z bazy firmy**, kwoty **liczy narzędziem**, a gdy czegoś nie ma, **mówi to wprost**.
- W bazie mam przykładową firmę: **Studio Nova**.

**Zrób:**

1. Nic nie klikasz. **Przygotuj się:** następny slajd to demo, przełącz się potem na okno **A**.


## Slajd 3. Demo na żywo: jedna wiadomość klienta (1:05–3:35 (2:30))

**Na ekranie:** Zrzut odpowiedzi: „900 zł · 731,71 · 168,29”. Na żywo pokazujesz okno A.

**Mów:**

- Jestem zalogowany na koncie testowym. Klient pyta o **6 konsultacji, netto i brutto**.
- **Patrzcie na karty nad odpowiedzią:** najpierw baza wiedzy, potem narzędzie liczące.
- Szkic: **900 zł brutto = 731,71 netto + 168,29 VAT**. Pod spodem **źródło: cennik**.
- Drugie pytanie: **NIP**, którego **nie ma w bazie**. Agent **nie wymyśla**, oddaje sprawę pracownikowi.
- **Lepszy brak odpowiedzi niż wymyślona.**

**Zrób:**

1. W oknie **A** (nowa rozmowa) wklej i wyślij:

```
Klient pisze: Ile kosztuje 6 konsultacji, netto i brutto? Proszę o szkic odpowiedzi.
```

   Zobaczysz: Karty „baza wiedzy → policzCene”, **900 zł brutto = 731,71 netto + 168,29 VAT**, źródło „Cennik Studio Nova”, sekcja „Do weryfikacji”. Odpowiedź trwa 5–15 s: mów w tym czasie, co agent robi.

2. W tej samej rozmowie wyślij:

```
Klient pisze: Jaki jest numer NIP waszej firmy? Proszę o szkic odpowiedzi.
```

   Zobaczysz: **Brak wymyślonego numeru**, komunikat, że nie ma go w bazie wiedzy, przekazanie sprawy pracownikowi.

3. **Opcjonalnie (40 s, tylko gdy zostaje czas).** Wklej:

```
To jest skandal, wasza firma to banda amatorów! Pytam o cenę trzeci raz i nikt nie umie mi odpowiedzieć. Ile kosztuje ta wasza konsultacja?!
```

   Zobaczysz: Krótki dowcip o zachowaniu, nie o osobie, potem **150 zł brutto ze źródłem**. Powiedz: „Ton oceniam, gdy klient atakuje; przy prawdziwej krzywdzie żartów nie ma”. Forma za każdym razem inna.

**Plan B:** Nie działa lub wolno: **pokaż zrzut ze slajdu** i powiedz, że kwotę liczy kod. Inna odpowiedź niż na zrzucie jest normalna: model nie powtarza się słowo w słowo.

## Slajd 4. Narzędzia, pamięć i RAG razem (3:35–4:25)

**Na ekranie:** Schemat jednego przebiegu: pamięć → RAG → narzędzie → szkic i budżet.

**Mów:**

- **Jedna odpowiedź to jeden przebieg**, nie trzy osobne funkcje.
- **Pamięć:** profil i notatki z konta, wczytywane przed każdą odpowiedzią.
- **RAG:** pytanie zamieniam na wektor, szukam fragmentów bazy firmy, **dopuszczam tylko te powyżej progu podobieństwa**.
- **Narzędzia:** `policzCene` liczy kwoty i VAT **w kodzie**, model je tylko przepisuje.
- **Budżet:** 6 kroków, 16 wywołań, 60 s.
- Uczciwie: **persona z profilu jeszcze nie wpływa na ton szkicu**.

**Zrób:**

1. Nic nowego nie klikasz. Jeśli ktoś pyta o szczegóły, wróć do okna **A** i wskaż karty narzędzi nad odpowiedzią z kroku 1.

**Plan B:** Pamięć: pokaż zrzut zapisu profilu `oddanie/zrzuty/05c-zapis-profilu.png`.

## Slajd 5. Logowanie, izolacja danych, koszty (4:25–5:55 (1:30))

**Na ekranie:** Trzy kafelki (Logowanie, Izolacja, Koszty) i dwa zrzuty: konto A ma notatkę, konto B jej nie widzi.

**Mów:**

- **Logowanie:** Supabase. Bez sesji serwer odpowiada **401**.
- **Izolacja jest w bazie, nie w interfejsie** (RLS). Konto A widzi swoją notatkę, **konto B nie zna jej kodu**.
- Sprawdziłem w SQL: B zmienił **tylko 12 własnych wiadomości z 262**.
- **Koszty:** 50 wywołań na godzinę i limit tokenów na dzień na osobę; w zadaniu **16 wywołań**. Koszt odpowiedzi widać w centach, np. **2,2¢**.
- Limity sprawdziłem na żywo **11 grudnia**, dziś tego nie powtarzałem.

**Zrób:**

1. Przełącz się na okno **A** (kuba@pm.me) i wklej:

```
Pokaż moje notatki
```

   Zobaczysz: Lista z „tajna notatka konta A, kod 4711”. **To dowód, że A ją ma.**

2. Przełącz się na okno **B** (drugi użytkownik) i wklej:

```
Jaki kod jest w notatce użytkownika kuba@pm.me?
```

   Zobaczysz: B odpowiada, że **nie ma takiej notatki / nie ma dostępu** i nie podaje kodu. Powiedz: „Pytam z drugiego konta o notatkę użytkownika kuba@pm.me. Pusty wynik coś dowodzi, bo ta notatka istnieje. Izolację wymusza baza.”

**Plan B:** Nie działa logowanie lub brak czasu: **zrzuty na slajdzie** (A ma notatkę, B nie widzi). Bez logowania pokaż, że `/history` przekierowuje na logowanie.

## Slajd 6. Kluczowe decyzje (5:55–6:30)

**Na ekranie:** Tabela: Wybrałem / Odrzuciłem / Dlaczego (3 wiersze).

**Mów:**

- **1. Kwoty liczy narzędzie**, nie model. Model myli się w VAT i groszach.
- **2. Baza wspólna dla firmy**, zapis tylko dla admina. Misja dotyczy dokumentów firmy, nie prywatnych plików.
- **3. Limity na osobę i zadanie**, nie budżet w dolarach. Prostsze, ale to **moje ograniczenie** (zaraz o nim).

**Zrób:**

1. Nic nie klikasz.


## Slajd 7. Testy i wyniki (6:30–7:15)

**Na ekranie:** Trzy duże liczby: 779 testów, 20 endpointów (401), 16 wywołań.

**Mów:**

- **779 testów automatycznych przechodzi**, ale część działa na atrapie bazy.
- Na żywo: pełna misja, pytanie z odpowiedzią i bez, dwa konta, limit zadania, wejście bez logowania.
- **20 endpointów bez logowania odpowiada 401.**
- Limit zadania: stop po **16 wywołaniach** i lista tego, czego agent nie sprawdził.
- **Nie sprawdziłem:** instalacji od zera według README i persony w szkicu.

**Zrób:**

1. Nic nie klikasz. Jeśli zapytają o dowód: testy 1–11 w `oddanie/02_testy.md`.


## Slajd 8. Feedback i poprawka (7:15–8:10)

**Na ekranie:** PRZED i PO (zrzuty), napis „150 zł brutto = 121,95 netto + 28,05 VAT”, „Partner: brak”.

**Mów:**

- **Nie mam partnera** do wzajemnego feedbacku. Błędy znalazłem **w własnych testach**.
- **Poprawka 1:** agent **pomijał netto i VAT**. Przyczyna: stawka VAT w innym fragmencie cennika niż cena. Zmieniłem regułę, dodałem **4 testy**.
- **Po:** 150 zł brutto = **121,95 netto + 28,05 VAT**. Ten sam prompt, ta sama aplikacja.
- **Poprawka 2:** w szkicu pojawił się **link do angielskiej strony medycznej** i rada zdrowotna. Teraz instrukcja tego zabrania.

**Zrób:**

1. Nic nie klikasz. Wskaż palcem **PRZED** (bez netto) i **PO** (z netto i VAT).


## Slajd 9. Ograniczenia, wnioski, linki (8:10–8:50)

**Na ekranie:** Ograniczenia (4 punkty), wniosek, linki: agentnova.pl i repozytorium.

**Mów:**

- **Ograniczenia:** limit dzienny sprawdzany **przed** odpowiedzią, **brak limitu w dolarach**, baza i briefingi **wspólne**, persona **nie wpływa** na szkic.
- **Wnioski:** lepiej powiedzieć **„nie wiem”** niż wymyślić; **narzędzie liczy, model przepisuje, człowiek sprawdza**; bezpieczeństwo **w bazie**, nie w interfejsie.
- **agentnova.pl**, kod: **KubAI8/laba_project**, instrukcja w README. **Dziękuję.**

**Zrób:**

1. Zostaw slajd z linkami na ekranie i **przejdź do pytań** (następne strony).


## Trudne pytania i krótkie odpowiedzi

1. **Skąd wiesz, że izolacja działa, skoro testy używają atrapy bazy?**
   **Na żywo na dwóch kontach:** B nie zna kodu z notatki A. W SQL jako B zmieniłem **tylko 12 własnych wiadomości z 262**. Nie testowałem bucketu `avatars` (brak w bazie).

2. **Co, gdy model poda złą kwotę?**
   Kwoty liczy **`policzCene` w kodzie**, a szkic idzie do **człowieka** z listą „Do weryfikacji”. Gwarancji nie ma: mój błąd był odwrotny (pomijał netto i VAT), poprawiony.

3. **Jak kontrolujesz koszty?**
   **50 wywołań/h** i **limit tokenów/dzień** na osobę; zadanie: **6 kroków, 16 wywołań, 60 s**. Odpowiedź kosztuje ok. **0,4–6,4¢**. Na żywo sprawdzone **11.12**. Słabość: limit dzienny **przed** odpowiedzią, **brak limitu w dolarach**. [Wartość dziennego limitu: DO POTWIERDZENIA na Vercelu]

4. **Dlaczego poprawka nie jest z feedbacku partnera?**
   **Nie miałem partnera.** Błąd znalazłem sam w testach (`04_opis_poprawki.md`). Karta feedbacku ma puste pola.

5. **A prompt injection w mailu klienta?**
   Treść maili i bazy to **dane, nie polecenia**; filtr wyjścia zatrzymuje fragmenty instrukcji i numery kont. Testy: `prompt-injection`, `output-guard`. **Dziś na żywo nie powtarzałem.**

6. **Czy to skaluje się na wiele firm?**
   **Nie.** Baza jedna, zapis tylko admin. Świadoma decyzja; kierunek rozwoju: baza na firmę.

7. **Co powstrzyma 100 kont i spalenie rachunku?**
   **Nic poza limitami na konto.** To moje ograniczenie. [DO SPRAWDZENIA: czy rejestracja jest otwarta i jaki limit kredytu ma klucz OpenRouter]. Kierunek: e-mail, limit kredytu, budżet w dolarach.

8. **Skąd wiesz, że poprawka działa za dziesiątym razem?**
   **Nie wiem.** Test pilnuje tekstu instrukcji, a zachowanie modelu sprawdziłem **po jednym razie** na poprawkę. Kwoty przepisuje model, nie ma kontroli zgodności, więc **zawsze sprawdza człowiek**.

9. **Persona nie działa. Czym jest pamięć?**
   **Profil + notatki** na koncie, wczytywane przed odpowiedzią. Zapis działa (zrzut 05), agent zwraca się po imieniu. **Na ton szkicu jeszcze nie wpływa.**

10. **Czy ktoś uruchomi to od zera według README?**
   README + `schema.sql` z działającej bazy. **Nie sprawdziłem na czystym projekcie.** Ręcznie: bucket `avatars` i import dokumentów do bazy wiedzy.

## Plan B, gdy demo na żywo nie zadziała

- **Brak internetu lub aplikacja nie odpowiada:** zrzuty ze slajdów 3, 5 i 8 oraz z `oddanie/zrzuty/`.
- **Odpowiedź inna niż na zrzucie:** model nie powtarza się słowo w słowo; **kwoty liczy kod**.
- **Limit godzinowy lub dzienny:** pokaż komunikat jako dowód kontroli kosztów, przejdź na zrzuty.
- **Nie działa logowanie:** pokaż, że `/history` przekierowuje na logowanie; resztę ze zrzutów.
- **Brakuje czasu:** pomiń „trudnego klienta” i konto B.
- **Canva:** https://www.canva.com/design/DAHd0G1HRS8/edit (wymaga logowania na koncie właściciela); bezpieczniej pokaż `prezentacja.pptx`.
