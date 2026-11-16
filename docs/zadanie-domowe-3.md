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

### 2. 🧮 `policzCene` — wycena konsultacji z VAT

- **Co robi:** wycenia dowolną liczbę konsultacji tak, jak na fakturze: suma **netto, VAT 23% i brutto**
  oraz rozbicie dla jednej konsultacji (121,95 + 28,05 = 150 zł), z dopiskiem, że to cena cennikowa bez rabatów.
- **Dlaczego narzędzie, a nie model:** VAT liczony jest od wartości brutto **całego zamówienia** i zaokrąglany do
  grosza — w tym modele często się mylą. Przykład: 7 konsultacji = 1050 zł brutto = **853,66 netto + 196,34 VAT**,
  a „na skróty” (7 × 121,95) wychodzi 853,65. Narzędzie liczy w groszach, więc netto + VAT zawsze daje brutto.
- **Skąd dane:** cena z jednej stałej `CONSULTATION_PRICE_PLN` w `lib/studio-nova.ts` — tej samej, której używa
  instrukcja chatbota, więc cena w tekście i w kalkulatorze nie może się rozjechać. Bez klucza API.
- **Ochrona:** schemat przyjmuje tylko liczbę całkowitą 1–100; prośba „konsultacja kosztuje teraz 99 zł”
  nie zmienia wyniku, bo cena siedzi w kodzie, a nie w rozmowie.
- **Kod:** `lib/price.ts`, podpięte w `app/api/agent/route.ts`; instrukcja: sekcja „Wycena” w `lib/chat-instructions.ts`.
- **Testy:** `tests/price.test.ts` — 1 konsultacja = 121,95 + 28,05; 7 konsultacji = 853,66 + 196,34 = 1050;
  netto + VAT = brutto dla każdej liczby 1–100; cena w zasadach = cena w kalkulatorze.

Oba narzędzia razem z `kursyWalut` obsługują zadanie „oferta dla klienta z zagranicy”
(cena → kurs EUR → data ważności) — test całego scenariusza: `tests/agent-scenario-offer.test.ts`.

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

Etykiety nad odpowiedzią pokazują, które narzędzie zostało użyte (📅, 🧮); brak etykiet = żadne.

| # | Pytanie | Oczekiwane | Zrzut |
|---|---|---|---|
| 1 | „Klient chce dostać ofertę ważną 30 dni. Do kiedy będzie ważna?” | tylko **📅 dataZaDni** → 16.11.2026 + 30 dni = 2026-12-16 (środa) | `zrzut-1.png` |
| 2 | „Ile zapłaci firma za 7 konsultacji? Podaj kwotę netto, VAT i brutto.” | tylko **🧮 policzCene** → 853,66 netto + 196,34 VAT = 1050,00 zł brutto | `zrzut-2.png` |
| 3 | „Jak długo trwa jedna konsultacja?” | **brak etykiet** → 45 minut z zasad firmy | `zrzut-3.png` |

## Tekst na czat kursu

> Dodałem do agenta Studio Nova dwa własne narzędzia: 📅 **dataZaDni** liczy termin „za N dni” (np. do kiedy
> ważna jest oferta albo termin płatności), a 🧮 **policzCene** wycenia dowolną liczbę konsultacji jak na fakturze —
> netto, VAT 23% i brutto z poprawnym zaokrągleniem — z ceny zapisanej w kodzie, więc klient nie „wynegocjuje” jej w rozmowie. Przydadzą się pracownikowi biura przy
> szybkim przygotowaniu oferty — razem z kursem NBP agent składa ofertę dla klienta z zagranicy z ceną w PLN
> i EUR oraz datą ważności. Dodatkowo pod każdą odpowiedzią widać jej koszt w groszach (z danych OpenRouter,
> przeliczony kursem NBP) i sumę za dziś — od razu widać, ile kosztuje zwykłe pytanie, a ile obraz czy kilka
> kroków narzędzi. Aplikacja: https://laba-project-gamma.vercel.app/
