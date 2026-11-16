# Zadanie domowe 3 — dwa własne narzędzia agenta (Studio Nova)

## Linki

- **Kod (GitHub):** https://github.com/KubAI8/laba_project
- **Ten dokument w repozytorium:** https://github.com/KubAI8/laba_project/blob/main/docs/zadanie-domowe-3.md
- **Aplikacja (Vercel):** https://laba-project-gamma.vercel.app/

## Narzędzia zrobione wspólnie na zajęciach (nie liczą się)

`web_search` (OpenRouter), `aktualnyCzas`, `kursyWalut` (NBP), `generujObraz` (Nano Banana 2).

## Moje narzędzia

### 1. 📅 `dataZaDni` — termin za N dni

- **Co robi:** liczy datę „za N dni od dziś” w polskim kalendarzu i podaje dzień tygodnia —
  np. ważność oferty („ważna 14 dni” → 2026-11-30, poniedziałek) albo termin płatności.
- **Skąd dane:** obliczenia w kodzie (strefa Europe/Warsaw), bez internetu i bez klucza API.
- **Dlaczego narzędzie, a nie model:** modele często mylą się w liczeniu dat. Narzędzie liczy w kalendarzu,
  a nie przez dodanie N × 24 h, więc zmiana czasu (doba 23 h / 25 h) nie przesuwa wyniku o dzień.
- **Kod:** `lib/current-time.ts` (`addDaysWarsaw`, `dataZaDni`), podpięte w `app/api/agent/route.ts`.
- **Testy:** `tests/agent-scenario-offer.test.ts` — 16.11 + 14 dni = poniedziałek 30.11, zmiana czasu 25.10, Sylwester.

### 2. 🌍 `swietaWKraju` — dni robocze i święta w kraju klienta

- **Co robi:** sprawdza, czy podana data jest **dniem roboczym w kraju klienta** (19 krajów: Polska, Niemcy, Ukraina,
  Wielka Brytania, USA…). Jeśli nie — podaje powód (weekend albo nazwa święta) i **najbliższy dzień roboczy**;
  wymienia też święta tylko regionalne (np. landy w Niemczech).
- **Skąd dane:** publiczne API świąt **Nager.Date** (`date.nager.at/api/v3/PublicHolidays/{rok}/{kraj}`), bez klucza API.
- **Dlaczego narzędzie, a nie model:** model zna typowe święta, ale myli się przy ruchomych datach, innych krajach
  i zmianach w prawie — np. **Wigilia jest w Polsce dniem wolnym od 2025 r.**, czego model może jeszcze nie wiedzieć.
  Najbliższy dzień roboczy po 24.12.2026 to dopiero **poniedziałek 28.12** (święta + weekend pod rząd).
- **Jak zbudowane:**
  - kraj z zamkniętej listy (`z.enum`) — model nie wymyśli kodu, którego API nie zna; data tylko jako RRRR-MM-DD;
  - **cache** kraj + rok — święta na dany rok pobierane raz, kolejne pytania bez zapytań do API;
  - „najbliższy dzień roboczy” przeskakuje weekendy i święta ciągiem, także przez Nowy Rok (dociąga kolejny rok);
  - awaria API → czytelny komunikat w polu `blad` zamiast błędu aplikacji.
- **Łańcuch z narzędziem 1:** pytanie „oferta ważna 30 dni — czy to dzień roboczy u klienta w Niemczech?” agent
  rozwiązuje w dwóch krokach: 📅 `dataZaDni` liczy datę → 🌍 `swietaWKraju` sprawdza ją w kalendarzu Niemiec.
- **Kod:** `lib/holidays.ts`, podpięte w `app/api/agent/route.ts`; instrukcja: sekcja „Terminy i święta” w `lib/chat-instructions.ts`.
- **Testy:** `tests/holidays.test.ts` (10) — 3.10 w Niemczech, Wigilia → 28.12, przejście przez Nowy Rok, święto
  regionalne, cache (1 zapytanie), awaria API, lista krajów, **łańcuch dataZaDni → swietaWKraju** na atrapie modelu.

## Inne narzędzia w aplikacji

- 🧮 `policzCene` — wycena konsultacji jak na fakturze (netto + VAT 23% + brutto, VAT od sumy, w groszach),
  z ceny w jednej stałej w kodzie: `lib/price.ts`, testy `tests/price.test.ts`.

## Dodatkowo: koszt każdej odpowiedzi

- **Co robi:** pod każdą odpowiedzią agenta widać koszt i liczbę tokenów, np. „≈ 0,42 gr · 1 830 tokenów”,
  a w nagłówku sumę za dziś („Dziś: ≈ 1,56 gr”). Po najechaniu myszką — dokładny koszt w USD i kurs NBP.
- **Skąd dane:** koszt podaje OpenRouter w odpowiedzi API (`usage.cost`, w USD) — dla modelu, który faktycznie
  odpowiedział, więc po zmianie modelu kwoty zmieniają się same, bez cennika w kodzie. Przeliczenie na złotówki:
  kurs USD z NBP (nasze narzędzie `kursyWalut`), pobierany raz dziennie. Bez dodatkowego klucza API.
- **Co liczy:** wszystkie kroki odpowiedzi czatu, obraz z narzędzia 🎨 (osobne zapytanie), przycisk
  „Wygeneruj obraz” i odczyt dokumentu do JSON. Suma za dziś zapisuje się w przeglądarce i zeruje następnego dnia.
- **Po co:** od razu widać, że pytanie z pięcioma krokami narzędzi albo obraz kosztuje wielokrotnie więcej
  niż zwykła odpowiedź — przydatne przy wyborze modelu i pilnowaniu budżetu.
- **Kod:** `lib/cost.ts`, `lib/cost-format.ts`, `lib/step-limit.ts` (sumowanie kroków). **Testy:** `tests/cost.test.ts`.

## Agent sam wybiera narzędzie — trzy pytania

Etykiety nad odpowiedzią pokazują, które narzędzie zostało użyte (📅, 🌍); brak etykiet = żadne.
Każde pytanie w nowej rozmowie. Oczekiwane wyniki dla dnia 16.11.2026.

| # | Pytanie | Oczekiwane | Zrzut |
|---|---|---|---|
| 1 | „Jaki dzień tygodnia będzie za 100 dni?” | tylko **📅 dataZaDni** → 2027-02-24, środa | `zrzut-1.png` |
| 2 | „Czy 24 grudnia 2026 to w Polsce dzień roboczy?” | tylko **🌍 swietaWKraju** → nie, Wigilia Bożego Narodzenia; najbliższy dzień roboczy: poniedziałek 28.12.2026 | `zrzut-2.png` |
| 3 | „Jak długo trwa jedna konsultacja?” | **brak etykiet** → 45 minut z zasad firmy | `zrzut-3.png` |

Bonus (łańcuch dwóch narzędzi): „Oferta dla klienta z Berlina ma być ważna 30 dni. Czy ten dzień jest roboczy w Niemczech?”
→ **📅 → 🌍**: 16.12.2026 (środa), dzień roboczy w Niemczech.

## Tekst na czat kursu

> Dodałem do agenta Studio Nova dwa własne narzędzia: 📅 **dataZaDni** liczy termin „za N dni” w polskim kalendarzu
> (np. do kiedy ważna jest oferta), a 🌍 **swietaWKraju** sprawdza w publicznym API świąt (Nager.Date), czy dany dzień
> jest roboczy w kraju klienta, i podaje najbliższy dzień roboczy — np. wie, że Wigilia jest w Polsce wolna od 2025 r.
> Przydadzą się pracownikowi biura przy ustalaniu terminów spotkań, ofert i płatności, zwłaszcza z klientami
> z zagranicy; agent łączy je sam: najpierw liczy datę, potem sprawdza ją w kalendarzu świąt.
> Aplikacja: https://laba-project-gamma.vercel.app/
