# 07. Audyt prezentacji: lista poprawek dla twórcy

Data: 15.12.2026 · prezentacja oddawana o 18:30 · audyt tylko do odczytu (niczego nie zmieniono w repozytorium, na stronie ani w Canvie).

**Czego audytor nie widział:** zalogowanej aplikacji (przyjął za dowód zrzuty i `02_testy.md`); slajdów 2–9 pliku `.pptx` jako obrazu (miniatura slajdu 1, reszta z XML i zrzutów); Canvę obejrzał przez konektor (miniatury 1–9), nie przez linki ze scenariusza. Próba sprawdzenia ośmiu endpointów bez logowania zwróciła 308 (przekierowanie) zamiast 401, więc jest **nierozstrzygnięta**.

## Werdykt

Prezentacja jest uczciwa i zgodna z kodem, ale ma dwa ryzyka, które mogą zepsuć 18:30:

1. **Dzienny limit tokenów.** Jedna odpowiedź zużywa 53 638 tokenów (⬡ na zrzucie slajdu 3, `lib/cost-format.ts:14`), a wartość limitu na Vercelu jest niepotwierdzona.
2. **Linki do Canvy w `05_scenariusz.md` prowadzą na ekran logowania.**

Kryterium 5 (prezentacja): teraz 3–4 z 5, po poprawkach na 15 minut 4–5. Najwięcej traci kryterium 2 (pamięć nie jest pokazana na żywo, −2 do −4 pkt), potem kryterium 3 (−1 do −2 pkt).

## Ustalenia

| Nr | Gdzie | Problem | Waga | Dowód |
|---|---|---|---|---|
| 1 | slajdy 3 i 5; `lib/rate-limit.ts:11` | Dzienny limit niepotwierdzony. Jedna odpowiedź = 53 638 tokenów (slajd 5: 28 912). Testy z dziś zużyły limit konta A. Wartość limitu podana trzy razy inaczej: domyślnie 10 000, Vercel 100 000, ok. 1 mln | krytyczna | `docs/zadanie-domowe-10.md:19`, `02_testy.md:4` |
| 2 | `05_scenariusz.md:123–124` | Linki do Canvy przekierowują na logowanie. Konektor pokazuje inne adresy: podgląd `https://www.canva.com/d/Q93-yrcvMME8Icf`, edycja `https://www.canva.com/d/MrbSkbVorAQihjO` | krytyczna | odpowiedź Canvy po otwarciu linku, wynik wyszukiwania projektów |
| 3 | slajd 7 (obie wersje) | „401 bez logowania, wszystkie endpointy”. Udokumentowane jest 12 tras. Niesprawdzone: `travel/summary`, `travel/compare`, `conversations/[id]`, `conversations/[id]/stop`, `profile`, `profile/avatar`, `profile/password`, `knowledge/documents/[id]`. „401” jako wielka liczba wygląda jak metryka | ważna | `02_testy.md:18`, `AUDYT_BEZPIECZENSTWA.md` §1 |
| 4 | slajdy 2 i 9 | „Kwoty z narzędzia”, „Kod liczy, model pisze”: mocniej niż dowód. Model sam woła `policzCene` z instrukcji, a nic w kodzie nie sprawdza zgodności liczb w szkicu z wynikiem narzędzia. Przy jednej konsultacji netto jest „przepisane z bazy” | ważna | `lib/chat-instructions.ts:51–61`, `04_opis_poprawki.md:28`, test 3 |
| 5 | slajd 5 | Zrzut nieczytelny (obraz 4,5" na slajdzie 10", tekst ok. 5 pt). Trzecia odpowiedź na zrzucie to odmowa modelu bez zapytania do bazy ("0 wywołań narzędzi"), więc nic nie dowodzi | ważna | `image-5-1.png` |
| 6 | slajd 4 i demo | Pamięć nie jest pokazana. Zrzut zapisu profilu (`05-test3-zapis-profilu.png`) nie trafił na slajd | ważna | `05_scenariusz.md:64–88` |
| 7 | slajd 8 | Napis „Partner: [DO UZUPEŁNIENIA]” na ekranie. Zrzuty przed/po za małe | ważna | slajd 8 |
| 8 | `05_scenariusz.md:34, 80–86` | Krok 3 dema (konto B) bez tekstu mówionego. Pusty wynik B nie dowodzi izolacji, jeśli nie widać, że A ma notatkę | ważna | scenariusz |
| 9 | slajd 7, `02_testy.md:19` | „Limitów nie wyczerpano na żywo”, a dowód jest z 11.12 | ważna | `docs/zadanie-domowe-10.md:46,76,79`, `vercel-limit-dzienny.png` |
| 10 | slajd 9 | Przemilczane: briefingi widoczne dla każdego zalogowanego, otwarta rejestracja, brak limitu w dolarach, brak `maxOutputTokens` | ważna | `AUDYT_BEZPIECZENSTWA.md` #1, #2, #4 |
| 11 | slajd 9, README | Repozytorium prywatne (GitHub zwraca 404). Lokalny `main` jest 2 commity przed `laba_project/main` (`0cf28e4`, `42a43d0`) | ważna | `git status`, `curl` |
| 12 | `02_testy.md` | `RATE_LIMIT_PER_HOUR` na Vercelu niesprawdzony; wcześniej obniżany na czas testu | drobna | `docs/zadanie-domowe-10.md:76` |
| 13 | `.pptx` | Czcionki podmienione w podglądzie, brak kopii PDF | drobna | `01_audyt.md:104` |
| 14 | slajd 6 | Kolumna „Dlaczego” zbyt lakoniczna („Prostsze”) | drobna | slajd 6 |

Dowody dla liczb, które się zgadzają: 771/771 testów (uruchomione 15.12), 900 = 731,71 + 168,29 (`lib/price.ts`), 121,95 + 28,05 = 150, 16 wywołań (`lib/agent-limits.ts:4`, test 7), 6 kroków (`lib/chat-instructions.ts:6`), 60 s (`lib/agent-limits.ts:5`; ostatni krok wymuszany po 45 s), 2,20¢ (zrzut slajdu 3).

## Dopasowanie do kryteriów

| Kryterium | Co pokazuje prezentacja | Brak | Ryzyko |
|---|---|---|---|
| 1. Demo i misja (15) | slajdy 1–3 i demo | nic poważnego | 0–1 pkt |
| 2. Narzędzia, pamięć, RAG (15) | RAG i `policzCene` w demo | pamięć poza demo | 2–4 pkt |
| 3. Logowanie, izolacja, koszty (10) | slajd 5 | nieczytelny zrzut, brak liczby limitu, nieużyty dowód z 11.12 | 1–2 pkt |
| 4. Repozytorium (5) | slajd 9 | repozytorium prywatne | do 5 pkt |
| 5. Prezentacja (5) | decyzje, ograniczenia, testy | patrz ustalenia | 1–2 pkt |
| 6. Feedback (5) | napis [DO UZUPEŁNIENIA] | brak partnera | znany brak |
| 7. Poprawka (5) | przed/po na slajdzie 8 | małe zrzuty, jeden przebieg po poprawce | 0–1 pkt |

## Czas, czytelność, demo

- **Czas:** 827 słów to ok. 6,9 min, plus demo ok. 2 min i trzy odpowiedzi po 5–15 s (zrzut slajdu 3: 15,4 s). Razem 9–10 min, bez zapasu na pytania. Slajdy 4 i 6 skróć do dwóch zdań.
- **Czytelność:** tekst na slajdach ma ≥18 pt, ale zrzuty mają efektywnie 5–8 pt. W Canvie slajdy 2, 6 i 9 są prawie puste, a zrzuty na 5 i 8 małe.
- **Ryzyka dema:** limit tokenów (ustalenie 1); model może pominąć netto (test 3) albo dopisać „NOVA10” (widać to na slajdzie 8 „po”); zimny start; logowanie drugiego konta w oknie prywatnym.
- **Plan B:** zrzuty na slajdach 3, 5 i 8 są dobre, ale brak planu B dla pamięci i brak nagrania ekranu.
- **Pytanie o NIP** dobrze pokazuje „nie zgaduje” (test 4b). **Test dwóch kont:** pokaż najpierw A z notatką, potem B.

## Co zmienić: od największego efektu

### Na 15 minut

1. Sprawdź na Vercelu nazwy i liczby `DAILY_TOKEN_LIMIT` i `RATE_LIMIT_PER_HOUR` oraz dzisiejsze zużycie konta A w `/admin/security` (5 min). Jeśli zostało mało: świeże konto albo podniesienie limitu na czas dema (zmiana zmiennej wymaga ponownego wdrożenia; potem przywrócić). Ryzyko: niskie.
2. Slajd 7: zamień „401 / wszystkie endpointy” na „HTTP 401 bez logowania: 12 sprawdzonych endpointów” (3 min).
3. Slajd 8: zamień „Partner: [DO UZUPEŁNIENIA]” na „Partner: brak; błąd z moich testów”. Dodaj duży napis „150 zł brutto = 121,95 netto + 28,05 VAT” (4 min).
4. Popraw linki w `05_scenariusz.md:123–124`, wypchnij 2 lokalne commity, dodaj prowadzącego jako współpracownika repozytorium (5 min).
5. Slajd 9: dopisz zdanie „Briefingi i baza wiedzy są wspólne, rejestracja jest otwarta, nie ma limitu w dolarach” (2 min).

### Na 45 minut

6. Slajd 5: przytnij zrzut do pierwszej odpowiedzi (pusty dziennik), powiększ, dołóż liczbę limitu (10 min).
7. Slajd 4: dołóż fragment zrzutu 05 i powitanie po imieniu (10 min). Sprawdź, czy imię w odpowiedzi pochodzi z profilu.
8. Slajd 7: dołóż dowód limitów z 11.12 (`vercel-limit-dzienny.png`), popraw test 9 w `02_testy.md` (10 min).
9. Demo: konto A pokazuje notatkę, potem B pyta; dopisz tekst mówiony do kroku 3 (5 min).
10. Powtórz test poprawki 3–5 razy na żywo i wpisz wynik (10 min).
11. Nagraj 60 s ekranu z całego dema jako plan B i wyeksportuj PDF (10 min).

### Na później

Odświeżyć `AUDYT_BEZPIECZENSTWA.md` (dziś nieaktualny: „RLS do sprawdzenia”, 4 tabele), `maxOutputTokens`, limit kredytu na kluczu OpenRouter, bucket `avatars`, test README na czystym projekcie Supabase.

## Nowe brzmienie trzech slajdów

**Slajd 4. „Jedna odpowiedź: pamięć, baza i kalkulator razem”**
Treść: „Pamięć: profil z konta. RAG: cennik z bazy wiedzy. Narzędzie: policzCene liczy kwoty. Jeden przebieg: 6 kroków, 16 wywołań, 60 s.”
Mówione: „To jeden przebieg, nie trzy funkcje. Najpierw agent wczytuje mój profil z konta, stąd zwraca się do mnie po imieniu. Potem szuka w bazie cennika i stawki VAT, a kwoty liczy narzędziem policzCene; widać to w kartach nad odpowiedzią. Budżet: sześć kroków, szesnaście wywołań, minuta. Uczciwie: pamięć wpływa dziś na powitanie, nie na ton szkicu.”

**Slajd 5. „Logowanie, izolacja, koszty: co sprawdziłem”**
Treść: „Bez sesji: HTTP 401. Konto B: notatki puste. SQL jako B: zmienił 12 własnych wiadomości z 262. Limity: 50/h i [N] tokenów dziennie, przekroczone na żywo 11.12.”
Mówione: „Logowanie sprawdzam na serwerze, bez sesji jest 401. Izolacja jest w bazie: konto B nie widzi notatek A, a test w SQL pokazał, że B zmienia tylko swoje dwanaście wiadomości z dwustu sześćdziesięciu dwóch. Limity: pięćdziesiąt wywołań na godzinę i [N] tokenów dziennie; oba przekroczyłem na żywo jedenastego grudnia. Uczciwie: briefingi i baza wiedzy są wspólne, rejestracja jest otwarta, a limitu w dolarach nie ma.”

**Slajd 7. „Co sprawdziłem i czego nie”**
Treść: „771 testów: wszystkie przechodzą. 12 endpointów bez logowania: 401. Limit zadania: stop po 16 wywołaniach. Nie sprawdzone: czysta instalacja według README.”
Mówione: „Mam siedemset siedemdziesiąt jeden testów i wszystkie przechodzą, ale część działa na atrapie bazy. Dwanaście endpointów bez logowania odpowiada 401. Limit zadania zadziałał: stop po szesnastu wywołaniach i lista tego, czego nie sprawdziłem. Nie sprawdziłem instalacji od zera według README i persony w szkicu.”

(Tekst na slajdach co najmniej 18 pt. `[N]` wpisz po sprawdzeniu limitu na Vercelu.)

## Pytania: ocena i trzy nowe

Istniejące (`05_scenariusz.md:97–118`): 1, 2, 4 i 6 dobre. W 3 brakuje liczby dziennego limitu i zużycia 53 tys. tokenów na odpowiedź. 5 opiera się na starych testach. 7 najsłabsze („nie sprawdziłem”).

8. **„Rejestracja jest otwarta, a limit to N tokenów na konto bez limitu w dolarach. Co powstrzyma 100 kont i spalenie Twojego rachunku?”** W aplikacji nic poza limitami na konto; to moje ograniczenie. Limit kredytu na kluczu OpenRouter [DO SPRAWDZENIA]; dalej: potwierdzanie e-mail i budżet w dolarach.
9. **„Poprawkę sprawdziłeś jednym przebiegiem, a test automatyczny sprawdza tylko tekst instrukcji. Skąd wiesz, że działa za dziesiątym razem?”** Nie wiem. Powtórzyłem test N razy [DO UZUPEŁNIENIA]. Kwoty liczy kod, ale przepisuje je model, i nie ma kontroli zgodności liczb.
10. **„Persona nie działa. Pokaż, że pamięć zmienia odpowiedź. Czym jest pamięć w Twoim agencie?”** Profil wczytywany do instrukcji przed każdą odpowiedzią (`app/api/agent/route.ts:206`); zapis działa (zrzut 05); wpływa na powitanie po imieniu [DO SPRAWDZENIA: czy imię pochodzi z profilu]; na ton szkicu jeszcze nie.

## Decyzja do podjęcia

**Pokaż wersję z Canvy, z kopią PDF.** Ma lepszy kontrast i duży napis „900 zł · 731,71 · 168,29” na slajdzie 3, a `.pptx` ma trzy suche punkty. Warunki: popraw linki, wprowadź zmiany 2, 3 i 5 z listy „Na 15 minut” w Canvie, wyeksportuj `.pptx` i PDF z Canvy i podmień `oddanie/prezentacja.pptx`, żeby oddany plik był tym samym, co pokazujesz.

## Trzy rzeczy na początek

1. Sprawdź limit tokenów (`DAILY_TOKEN_LIMIT` na Vercelu i zużycie konta A dziś) i w razie potrzeby zabezpiecz demo.
2. Popraw slajdy 7 i 8 („wszystkie endpointy”, „[DO UZUPEŁNIENIA]”) oraz linki do Canvy w `05_scenariusz.md`.
3. Wypchnij 2 lokalne commity i daj prowadzącemu dostęp do repozytorium. Potem przećwicz demo na żywo z kontem A→B i miej nagranie jako plan B.
