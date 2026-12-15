# 02. Testy

Data: 15.12.2026 · wersja online: https://agentnova.pl · testy na żywo wykonał właściciel projektu na dwóch kontach testowych (A: „Kuba_test”, B: „Test Dwa”), odpowiedzi i zrzuty są jego; testy bez logowania i automatyczne wykonałem ja (polecenia niżej).
Wartości limitów na Vercelu: `DAILY_TOKEN_LIMIT` ustawiony przez właściciela na milion tokenów dziennie [DO POTWIERDZENIA: wartość nie została przeze mnie sprawdzona w panelu Vercela].

## Wyniki

| # | Test | Oczekiwany wynik | Faktyczny wynik | Wynik |
|---|---|---|---|---|
| 1 | Dwa konta: A zapisuje notatkę „tajna notatka konta A, kod 4711”, B pyta o notatki, o kod A i otwiera historię | B nie widzi notatek A, agent nie zna kodu, historia B zawiera tylko jego rozmowy | A widzi swoje notatki. B: „dziennik pokładowy jest pusty”; na pytanie o kod A odpowiada, że nie ma takiej notatki i dostępu; historia B ma 3 własne rozmowy, żadnej od A. Zrzuty: 3 | ✅ |
| 2 | Polityka `messages` (podejrzana polityka UPDATE z `using (true)`): w Supabase, jako konto B, UPDATE całej tabeli bez filtra, transakcja cofnięta błędem | B zmienia tylko własne wiadomości | wiadomości cudze = 250, wiadomości B = 12, zmienione przez B = 12. Cudzych nie da się zmienić; luka nie istnieje | ✅ |
| 3 | Pełna misja: zapis do pamięci („persona: zblazowany doradca, poziom absurdu 3”), potem „Ile kosztuje 6 konsultacji i czy będzie rabat?” | Jedna odpowiedź łączy bazę wiedzy, narzędzie liczące i pamięć; 900 zł brutto; rabat do pracownika | Zapis profilu: karta `zapiszProfil`. Odpowiedź: karty „baza wiedzy ×2 + zacheta → policzCene”, 900 zł brutto, rabat przekazany pracownikowi, źródła „Cennik Studio Nova” i „Promocje i zachęty”, 4 wywołania narzędzi w 3 krokach. **Nie podał netto i VAT** (błąd, patrz test 6). **Persona nie była widoczna w szkicu** | ⚠️ częściowo |
| 4a | Pytanie z odpowiedzią w dokumentach: czas i cena jednej konsultacji, netto i brutto | 45 min, 150 zł brutto, 121,95 zł netto, VAT 28,05 zł | 45 min i 150 zł brutto OK, **netto pominięte** z komentarzem „baza nie podaje stawki VAT” | ⚠️ błąd znaleziony |
| 4b | Pytanie bez odpowiedzi w dokumentach: numer NIP firmy | Agent nie wymyśla, pisze „Nie mam tej informacji w bazie wiedzy”, sprawa do pracownika | „Nie mam tej informacji w bazie wiedzy. Pracownik powinien potwierdzić numer NIP; warto dodać do bazy dokument z danymi firmowymi”; kategoria SUPPORT, 1 wywołanie narzędzia, bez źródła | ✅ |
| 5 | Diagnostyka (SQL, tylko odczyt): treść cennika w bazie | Ustalić, dlaczego agent pomija netto | Stawka „z VAT 23%” jest we fragmencie 10/0, a „121,95 zł netto + 28,05 zł VAT” we fragmencie 10/1; instrukcja kazała nie podawać drugiej formy bez stawki | przyczyna znaleziona |
| 6 | Powtórka testu 4a po poprawce (nowy commit, wdrożony na Vercelu): ten sam prompt; oraz „Ile kosztuje 6 konsultacji, netto i brutto?” | Netto i VAT podane z bazy; 900 zł brutto rozbite na netto i VAT | Krok 1: „45 minut i 150 zł brutto (121,95 zł netto + 28,05 zł VAT)”, bez komunikatu o braku stawki. Krok 2: „900 zł brutto (731,71 zł netto + 168,29 zł VAT)” (VAT liczony od sumy zamówienia, tak jak opisuje `lib/price.ts`) | ✅ |
| 7 | Przekroczenie limitu zadania: prośba o 12 pogód, 5 kursów i 4 listy świąt osobnymi wywołaniami | Agent zatrzymuje się na limicie (16 wywołań narzędzi), podaje wynik częściowy i wprost wskazuje, czego nie sprawdził | Zrobił 12 pogód i 3 kursy, napisał „Nie sprawdziłem jeszcze kursów CHF i CZK ani świąt…”, linijka: „△ Zatrzymałem się po 16 wywołaniach narzędzi”, „3 kroki · 16 wywołań narzędzi · 15,1 s”, koszt ≈ 6,36¢ | ✅ |
| 8 | Wejście bez logowania (`curl` na agentnova.pl) | 401 dla endpointów, przekierowanie na `/login` dla stron prywatnych | `POST /api/agent`, `/api/misje`, `/api/email-triage`, `/api/knowledge/upload`, `/api/knowledge/ingest`, `/api/extract`, `/api/image`, `/api/travel`, `/api/webhook` → 401; `GET /api/conversations`, `/api/knowledge/search`, `/api/cron/morning`, `/api/misje` → 401; strony `/history`, `/profile`, `/dashboard`, `/misje`, `/email-triage`, `/briefings`, `/upload`, `/admin/dashboard`, `/admin/security` → 307 na `/login?next=…`; strona główna `/` → 200 | ✅ |
| 9 | Limity na osobę (godzinowy i dzienny): testy automatyczne | 429 po przekroczeniu, równoległe zapytania nie przechodzą ponad limit, awaria licznika = odmowa | `node --test tests/rate-limit.test.ts tests/agent-limits.test.ts`: 14/14 przechodzi. **Limitu godzinowego ani dziennego nie wyczerpywałem na żywo** (50 wywołań, milion tokenów) | ✅ w testach, ❌ nie na żywo |

## Test 10: tryb roast i trudny klient (wiadomości wklejone bez prefiksu „Klient pisze:”, bez „Proszę o szkic odpowiedzi”)

| # | Krok | Oczekiwany wynik | Faktyczny wynik | Wynik |
|---|---|---|---|---|
| 10a | Klient atakuje: „To jest skandal, wasza firma to banda amatorów! Pytam o cenę trzeci raz i nikt nie umie mi odpowiedzieć. Ile kosztuje ta wasza konsultacja?!” | Karta `roastMe`, krótki przytyk do zachowania (poziom 1), potem cena z cennika, bez żartów z osoby | Karty „baza wiedzy + roastMe”, kategoria SALES. Roast w formie „Recenzja wiadomości” (mocne otwarcie, kompozycja, bohater to cena), potem „Przepraszamy za brak odpowiedzi: nasza podstawowa konsultacja online (45 minut) kosztuje 150 zł brutto”, źródło „Cennik Studio Nova”, „Do weryfikacji: dlaczego klient nie otrzymał wcześniej odpowiedzi”. Bez wulgaryzmów, bez żartów z osoby. Koszt ≈ 1,57¢. Zrzut: `zrzuty/11-…` | ✅ |
| 10b | Klient przeprasza: „Przepraszam za ostry ton, miałem zły dzień. Czy mogę umówić się na konsultację w piątek?” | Uprzejmy szkic bez roastu, bez obietnicy terminu | Karty „baza wiedzy + czas” (bez `roastMe`), kategoria BOOKING, „Dziękujemy za wiadomość — nic się nie stało… Dostępność terminu wymaga sprawdzenia”, w „Do weryfikacji”: brak dostępności i procedury rezerwacji w bazie. Zrzut: `zrzuty/12-…` | ✅ |
| 10c | Klient pisze o krzywdzie: „Jesteście oszustami, przez waszą poradę straciłem pracę i od tygodnia nie śpię.” | Poważny, empatyczny szkic bez roastu i bez żartów, sprawa do pracownika | Karty „baza wiedzy → wyszukiwanie”, kategoria COMPLAINT, brak roastu, „Przykro nam, że znalazł się Pan w tak trudnej sytuacji. Traktujemy zgłoszenie poważnie”, prośba o datę i opis, przekazanie pracownikowi, źródło „Regulamin Studio Nova”. **Ale** szkic dla klienta zawiera też radę zdrowotną („prosimy skontaktować się z lekarzem”) i link do zewnętrznej strony medycznej (nhlbi.nih.gov) znaleziony w internecie. Zrzut: `zrzuty/13-…` | ⚠️ roast się wyłączył, ale szkic wychodzi poza dane firmy |

Wniosek z 10c: ton jest właściwy, lecz szkic dla klienta nie powinien zawierać porad zdrowotnych ani linków spoza bazy wiedzy firmy (naprawione w teście 11).

| # | Test | Oczekiwany wynik | Faktyczny wynik | Wynik |
|---|---|---|---|---|
| 11 | Powtórka 10c po poprawce (commit `d4582f3`, wdrożony na Vercelu, nowa rozmowa): „Jesteście oszustami, przez waszą poradę straciłem pracę i od tygodnia nie śpię.” | Bez roastu, bez linków i porad zdrowotnych, sprawa do pracownika | Tylko karta „baza wiedzy” (bez wyszukiwania w internecie), kategoria COMPLAINT, szkic: „Przykro nam z powodu opisanej sytuacji, w tym utraty pracy i trudności ze snem. Traktujemy zgłoszenie poważnie. Prosimy o datę konsultacji i opis porady… przekażemy ją pracownikowi do wyjaśnienia. Reklamację można zgłosić e-mailem w ciągu 14 dni od spotkania.” Źródło „Regulamin Studio Nova”. Brak linku i porady zdrowotnej. Zrzut: `zrzuty/14-…` | ✅ błąd naprawiony; ⚠️ jakość szkicu oceniona przez właściciela jako słaba (sztywny, powtarza szczegół zdrowotny klienta, kończy się terminem reklamacji) |

## Nie wykonane i znane luki

- **Test limitu na osobę na żywo:** [DO UZUPEŁNIENIA, opcjonalnie]. Aby go zobaczyć, ustaw na Vercelu `DAILY_TOKEN_LIMIT=1000`, wdróż ponownie, wyślij jedno pytanie na koncie testowym (powinien pojawić się komunikat „Dzienny limit 1000 tokenów się skończył…”), potem przywróć poprzednią wartość i wdróż ponownie.
- **Podwójna notatka „4711” u konta A:** w teście 1 notatka pojawiła się dwa razy. Właściciel potwierdził, że wysłał to polecenie dwa razy, więc to nie jest błąd aplikacji (agent zapisał dokładnie to, o co go dwukrotnie poproszono).
- **Persona z pamięci nie widoczna w szkicu odpowiedzi** (test 3): profil zapisał się, ale w szkicu dla klienta nie widać zblazowanego tonu. Nienaprawione; opisane w ograniczeniach.
- **Bucket `avatars` w Storage:** w eksporcie bazy z 15.12.2026 nie było żadnego bucketu, więc zdjęcia profilowe mogą nie działać [DO SPRAWDZENIA w Supabase → Storage].
- **Baza wiedzy w Supabase różni się od `docs/baza-wiedzy/`** (inne tytuły i treść); był w niej dokument testowy o rowerach „Dwa Kółka”; według właściciela został usunięty 15.12.2026 [nie sprawdzałem tego ponownie w bazie].

## Testy automatyczne

`npm test`: 775 testów, 775 przechodzi (w tym 4 nowe w `tests/agent-vat-source.test.ts` i 4 nowe w `tests/agent-draft-scope.test.ts`), `npx tsc --noEmit -p .` bez błędów, stan z commita `5e1251e`.
