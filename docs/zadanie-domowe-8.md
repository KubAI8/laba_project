# Zadanie domowe 8 — Misje: od danych wejściowych do gotowego wyniku (triage maili, raport, porównywarka, notatki ze spotkania)

## Linki

- **Kod (GitHub):** https://github.com/KubAI8/laba_project
- **Misje, triage maili, koszty na każdej stronie, Shift+Enter w czacie:** https://github.com/KubAI8/laba_project/commit/5bf3edb
- **Poprawki po testach („kiedyś” to nie termin, nawigacja na telefonie):** https://github.com/KubAI8/laba_project/commit/3182fb5
- **Ten dokument w repozytorium:** https://github.com/KubAI8/laba_project/blob/main/docs/zadanie-domowe-8.md
- **Aplikacja (Vercel):** https://laba-project-gamma.vercel.app/ (strony `/email-triage` i `/misje`, po zalogowaniu). Nowych zmiennych
  środowiskowych nie ma; misja z zapisem korzysta z tabeli `mission_runs` (RLS) w Supabase.

Testy w przeglądarce: `localhost:3000`, prawdziwa baza Supabase i prawdziwy model (4.12.2026).

## Zadanie z warsztatu — kryteria i gdzie je widać

| Kryterium | Pkt | Co jest zrobione | Gdzie |
|---|---|---|---|
| Triage: kategorie, priorytety i szkice | 3 | Do 10 maili rozdzielonych `---`, każdy osobnym wywołaniem modelu z polami sprawdzanymi na serwerze; kategoria i priorytet z zamkniętej listy, szkic z podpisem „Zespół obsługi”; przed szkicem przeszukanie bazy wiedzy, „📎 Źródło” albo `[DO UZUPEŁNIENIA: …]`; karty od najwyższego priorytetu i podsumowanie | `app/email-triage`, `lib/email-triage.ts`, `lib/email-split.ts`, `app/api/email-triage` |
| Raport ze źródłami | 3 | Wyszukiwanie w internecie, sekcje Podsumowanie / Fakty z numerem źródła / Wnioski / Czego nie udało się ustalić / Źródła; linki tylko do stron, które wróciły z wyszukiwania | `lib/run-mission.ts`, `lib/mission-research.ts` |
| Porównanie trzech firm z rekomendacją | 3 | „Porównywarka” (2–5 firm, 2–5 kryteriów): tabela budowana na serwerze, komórka bez źródła = „brak danych”, rekomendacja z warunkiem „jeśli zależy Ci na…” albo informacja, że brak podstaw; opcjonalne „Dla kogo wybieramy” | `lib/comparison.ts`, `app/misje/comparison-table.tsx` |
| Własna działająca misja | 4 | „Notatki ze spotkania”: bez narzędzi; Ustalenia, Zadania (kto, co, do kiedy), Pytania otwarte; brak osoby lub terminu jest oznaczony; przy pustych danych prośba o uzupełnienie; zapis w Supabase i pięć ostatnich wykonań | `lib/meeting.ts`, `lib/mission-runs.ts` |
| Opis ograniczenia | 1 | patrz niżej | — |

Lista misji (nazwa, opis, pola, instrukcje dla modelu) jest w jednym miejscu: `lib/missions.ts`. Każdy nowy endpoint najpierw sprawdza
zalogowaną osobę i bez niej zwraca **401**, zanim wywoła model. Agent niczego nie wysyła.

### Zrzuty

**Triage maili**

![Triage maili](zadanie-domowe-8/01-triage.png)

**Raport ze źródłami**

![Raport](zadanie-domowe-8/02-raport.png)

**Porównanie trzech firm**

![Porównanie](zadanie-domowe-8/03-porownanie.png)

**Zapis wyników własnej misji**

![Wiersze w Supabase](zadanie-domowe-8/supabase-mission-runs.png)

![Ostatnie wykonania](zadanie-domowe-8/ostatnie-wykonania.png)

## Opis ograniczenia

Serwer pilnuje, że źródło naprawdę wróciło z wyszukiwania i że numer przy fakcie istnieje, ale **nie sprawdza, czy strona rzeczywiście to
mówi**. Ceny w porównaniu zmieniały się między uruchomieniami (Duolingo: raz 34,99 zł, raz 44,99 zł), bez „w Polsce” w kryterium przyszły
kwoty w USD, a kwoty „za trzy abonamenty” to mnożenie modelu, nie cena ze strony. Dlatego liczby i daty trzeba sprawdzić w źródłach przed użyciem.

## Praca domowa — własny scenariusz

**Scenariusz:** po pracy zostają luźne notatki. Misja „Notatki ze spotkania” zamienia je w listę ustaleń, zadań (kto, co, do kiedy) i pytań
otwartych. Test na prawdziwych notatkach z sesji pracy nad tą aplikacją z 4.12.2026 (spisanych z pomocą asystenta, bez cudzych danych).

### Dwa zdania opisu na czat kursu

> Zbudowałem misję, która z luźnych notatek robi listę ustaleń, zadań z osobą i terminem oraz pytań otwartych, bez zgadywania: czego w
> notatkach nie ma, to jest oznaczone jako „brak danych”. Szacuję, że razem z przygotowaniem i kontrolą oszczędza około 5 minut na jednych
> notatkach (ok. 7 minut zamiast 12).

### Trzy zrzuty

**1. Dane wejściowe**

![Dane wejściowe](zadanie-domowe-8/04-notatki-wejscie.png)

**2. Wynik misji**

![Wynik](zadanie-domowe-8/05-notatki-wynik.png)

**3. Miejsce poprawione po kontroli:** w wyniku „kiedyś” trafiło do kolumny „Do kiedy”, a to nie jest termin. Po poprawce przy tym zadaniu
jest „brak terminu (brak danych)”.

![Po poprawce](zadanie-domowe-8/06-notatki-po-poprawce.png)

### Czas (szacunek, nie pomiar stoperem)

| Etap | Ręcznie | Z agentem |
|---|---|---|
| Uporządkowanie notatek | 12 min | — |
| Przygotowanie danych | — | 2 min |
| Praca agenta (z czekaniem) | — | 1 min |
| Kontrola wyniku | — | 3 min |
| Poprawki | — | 1 min |
| **Razem** | **12 min** | **7 min** |

Oszczędność: **około 5 minut na jednym zadaniu**.

## Wyniki testów w przeglądarce

| # | Test (skrót) | Wynik |
|---|---|---|
| 1 | Nowy endpoint bez ciasteczek | ✅ 401 |
| 2 | Triage 5–6 maili | ✅ komplet pól, bez obietnic wpłaty i zwrotu, kolejność od wysokiego priorytetu, podsumowanie |
| 3 | Triage z jednym za długim mailem | ✅ błąd tylko na jego karcie |
| 4 | Triage z bazą wiedzy | ✅ cena warsztatów jako `[DO UZUPEŁNIENIA]`, pakiet Start ze źródłem, „Kopiuj szkic” bez źródła |
| 5 | Shift+Enter w czacie | ✅ nowa linijka |
| 6 | Raport (fotowoltaika) | ✅ sekcje, fakty z numerami, źródła, data, kopiowanie |
| 7 | Porównanie z biurem jako odbiorcą | ✅ rekomendacja z warunkiem i odniesieniem do biura |
| 8 | Porównanie z firmą zmyśloną | ✅ „brak danych” zamiast zgadywania |
| 9 | Porównanie dwóch firm | ✅ dwie kolumny (ceny w USD, bo kryterium bez „w Polsce”) |
| 10 | Notatki: puste pole | ✅ prośba o uzupełnienie |
| 11 | Notatki: zapis i otwarcie zapisanego wyniku | ✅ wiersze w `mission_runs` (user_id wypełnia baza), lista pięciu |

Nie sprawdzone w przeglądarce: linia kosztu przy analizie wiadomości, podróży i wgrywaniu dokumentu; tekst nie na temat w misji notatek;
nawigacja na prawdziwym telefonie.

## Co wyszło w testach i co poprawiono

- Lokalny `main` był 82 commity za wersją z Vercela — zaktualizowany przed pracą.
- Misja zwracała „Model nie odpowiedział”, bo serwer deweloperski trzymał starą wersję modułu — restart.
- „kiedyś” jako termin zadania — serwer traktuje mgliste określenia jak brak terminu.
- Po dodaniu dwóch pozycji nawigacja nie mieściła się na wąskim ekranie — zawija się (sprawdzone na uproszczonej kopii strony).
- Na życzenie po testach: „Porównywarka” przyjmuje 2–5 firm, każdą misję można wysłać z brakami (dostaje prośbę o uzupełnienie),
  „Koszt dziś” jest w nagłówku każdej strony.

## Testy automatyczne

`npm test`: **643 / 643**, `npm run build` przechodzi. Nowe pliki: `tests/email-triage.test.ts`, `tests/missions.test.ts`,
`tests/comparison.test.ts`, `tests/meeting.test.ts`, `tests/mission-runs.test.ts` (rozszerzone m.in. testy sesji, kosztów i nawigacji).
W teście o zakazie emoji jest jeden wyjątek: spinacz „📎 Źródło” w triage (znak z treści zadania).

## Krótki opis zmian

Dwie nowe strony (`/email-triage`, `/misje`) i ich endpointy; wynik każdej misji w polach sprawdzanych na serwerze; źródła tylko z
wyszukiwania; koszty OpenRouter na płatnych endpointach i licznik „Koszt dziś” na każdej stronie; zapis wykonań misji notatek klientem
zalogowanej osoby (RLS); pole czatu wielowierszowe (Enter wysyła, Shift+Enter nowa linijka).
