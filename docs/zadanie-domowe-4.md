# Zadanie domowe 4 — ReAct, asystent podróży i własny scenariusz wielokrokowy (Studio Nova)

## Linki

- **Kod (GitHub):** https://github.com/KubAI8/laba_project
- **Ten dokument w repozytorium:** https://github.com/KubAI8/laba_project/blob/main/docs/zadanie-domowe-4.md
- **Aplikacja (Vercel):** https://laba-project-gamma.vercel.app/ (czat, zakładka „Podróż”, strona `/dashboard`)
- **Commit z tą pracą:** https://github.com/KubAI8/laba_project/commit/fcbab1f

## Zadanie 4 — kryteria i gdzie je widać

| Kryterium (po 4 pkt) | Co jest zrobione | Gdzie |
|---|---|---|
| Osiem działających narzędzi | pogoda, waluty, święta, Wikipedia, kalkulator, czas, notatki, diagnostyka (+ dataZaDni, swietaWKraju, policzCene, generujObraz i „na luzie”) | `app/api/agent/route.ts`, `lib/*.ts` |
| Pętla ReAct i stan między krokami | limit 6 kroków; lista kroków nad odpowiedzią (`1. 🕒 czas → 2. 🌤️ pogoda ×3`); wynik każdego narzędzia wraca do modelu w następnym kroku; instrukcja „użyj narzędzia, przeczytaj wynik, dopiero wtedy zdecyduj o następnym kroku” | `lib/chat-instructions.ts`, `lib/tool-labels.ts` |
| Limit iteracji i obsługa błędów | 6 kroków, 16 wywołań narzędzi, 60 s na zadanie; 10 s na odpowiedź źródła („Źródło nie odpowiada”); błąd narzędzia → agent nie ponawia i oddaje wynik częściowy; przycisk Stop; pod odpowiedzią: kroki · wywołania · czas | `lib/agent-limits.ts`, `lib/run-stats.ts` |
| Dashboard z pięciu źródeł i czasem pobrania | `/dashboard` i zakładka „Podróż”: pogoda (Open-Meteo), waluta (NBP), święta (Nager.Date), Wikipedia, czas (strefa IANA); każda karta ma źródło, godzinę pobrania i stan OK / Ładuję… / Brak danych; „Odśwież”; podsumowanie od agenta; tryb „Porównaj” dla dwóch miast | `lib/travel.ts`, `app/travel-assistant.tsx`, `app/api/travel/*` |

## Praca domowa — własny scenariusz wielokrokowy

**Scenariusz: roast → wycena → karta → rada dobrana do karty** (łączy narzędzie firmowe z narzędziami „na luzie”).

Jedno polecenie użytkownika:

```
Roastuj mnie za to, że odkładam wycenę. Potem policz cenę 6 konsultacji i wylosuj kartę na pocieszenie, a do karty dobierz radę na dziś.
```

Kroki agenta (każdy korzysta z wyniku poprzedniego):

1. 🔥 `roastMe` — losuje formę roastu i granice (zasady idą do odpowiedzi).
2. 🧮 `policzCene(6)` — kwota brutto **900 zł** do wstawienia w odpowiedzi.
3. 🔮 `kartaDnia(1)` — losuje kartę (np. *The Tower*) i jej znaczenie.
4. 🧘 `radaNaDzis(temat)` — **temat rady wybiera agent z karty z kroku 3** (np. *The Tower* → `change`),
   więc kroku 4 nie da się wykonać równolegle z krokiem 3.
5. Odpowiedź: roast, kwota, karta (z dopiskiem, że to zabawa), rada.

### Jak sprawdzić w przeglądarce (trzy przebiegi)

Każdą wiadomość wysyłaj w nowej rozmowie (odśwież stronę). Nad odpowiedzią widać listę kroków, pod nią `kroki · wywołania · czas`.

**A. Zwykły przebieg** — polecenie z góry. Oczekiwane: nad odpowiedzią `1. 🔥 roastMe → 2. 🧮 policzCene → 3. 🔮 kartaDnia → 4. 🧘 radaNaDzis`,
w odpowiedzi roast, 900 zł, karta z dopiskiem „to zabawa” i rada związana z kartą; pod odpowiedzią np. `4 kroki · 4 wywołania narzędzi · 12,3 s`.

**B. Limit** — za dużo pracy na 6 kroków i 16 wywołań:

```
Roastuj mnie za to, że odkładam wycenę. Potem dla każdego z 8 klientów policz cenę 6 konsultacji, wylosuj kartę i dobierz do niej radę.
```

Oczekiwane: agent zatrzymuje się na limicie, pod odpowiedzią jest „⚠ Zatrzymałem się po … — powyżej to, co udało się ustalić”
i tekst z tym, co zdążył zrobić, zamiast pustej odpowiedzi.

**C. Błąd narzędzia** — jedno ze źródeł nie zwraca danych:

```
Roastuj mnie za to, że odkładam wycenę. Potem sprawdź pogodę w mieście Xyzqwerty i wylosuj kartę na pocieszenie.
```

Oczekiwane: pogoda zwraca „Nie znalazłem miasta”, agent **nie ponawia** tego wywołania, mówi wprost, że pogody nie sprawdził,
i kończy wynikiem częściowym (roast + karta).

### Dwa zdania opisu na czat kursu

> Dodałem scenariusz wielokrokowy: jedno polecenie uruchamia roast (🔥), wycenę 6 konsultacji (🧮), losowanie karty tarota (🔮)
> i radę, której temat agent sam wybiera z wylosowanej karty (🧘) — czyli każdy kolejny krok korzysta z wyniku poprzedniego.
> Agent pilnuje limitów (6 kroków, 16 wywołań narzędzi, 60 s), a gdy narzędzie zwróci błąd, nie ponawia go, tylko mówi wprost,
> czego nie udało się sprawdzić, i oddaje wynik częściowy.

## Wynik testów

Testy automatyczne: **157 / 157 przechodzi** (`node --test tests/*.test.ts`), `npm run build` bez błędów.

Scenariusz ma własny plik `tests/agent-scenario-roast.test.ts` (prawdziwe narzędzia i pętla AI SDK z limitami z route,
atrapy tylko dla modelu i sieci):

| Test | Co sprawdza |
|---|---|
| roast → cena → karta → rada | kolejność narzędzi; temat rady (`change`) wynika z karty; każde wywołanie modelu widzi wynik poprzedniego; kwota 900 zł |
| błąd narzędzia | nieznane miasto → `blad`; to samo wywołanie ponowione przez model jest blokowane (API pytane raz); drugie narzędzie działa; odpowiedź mówi, czego nie sprawdzono |
| limit kroków | model, który „losuje bez końca”, zatrzymuje się po 6 krokach; ostatni krok bez narzędzi; zamiast pustej odpowiedzi jest tekst |
| limit wywołań | wywołania ponad 16 nie trafiają do API |

Sprawdzone też na działającej aplikacji (serwer produkcyjny, prawdziwy model i prawdziwe API):

- endpointy `/api/travel`, `/api/travel/summary`, `/api/travel/compare`, `/api/agent` i `/api/extract` bez sesji zwracają **401**;
- `/api/travel` odsyła karty strumieniem (pierwsza po ok. 0,3 s, reszta w miarę gotowości), a brak jednego źródła
  (np. waluta dla Argentyny) nie psuje pozostałych czterech kart;
- podsumowanie zaczyna się od zdania o brakujących źródłach, a polecenie wstrzyknięte w kartę jest ignorowane;
- rekomendacja w trybie „Porównaj” (Lizbona vs Oslo) wybiera jedno miasto i uzasadnia je liczbami z kart.

Testy limitów i błędów scenariusza działają na atrapie modelu, więc dowodzą mechanizmu (pętla, limity, blokada powtórek).
Zachowanie prawdziwego modelu w scenariuszu najłatwiej obejrzeć, wysyłając trzy polecenia z sekcji wyżej.

## Krótki opis zmian (do oddania)

- **Pętla ReAct:** limit 6 kroków, instrukcja pracy krok po kroku, lista kroków z numerami nad odpowiedzią,
  komunikat „Zatrzymałem się po … ” z tym, co udało się ustalić.
- **Limity i błędy:** 16 wywołań narzędzi, 60 s na zadanie, 10 s na źródło, brak ponawiania nieudanego wywołania,
  przycisk Stop (agent po Stop nie wraca do przerwanego zadania bez wyraźnej prośby), statystyka pod odpowiedzią.
- **Asystent podróży:** `/dashboard` i zakładka „Podróż” — pięć kart z tych samych funkcji co narzędzia agenta,
  każda z własnym stanem i godziną pobrania; padnięte źródło nie psuje pozostałych; podsumowanie od agenta
  mówi wprost, czego zabrakło; tryb „Porównaj” z rekomendacją.
- **Scenariusz własny:** roast → wycena → karta → rada (opis wyżej), z regułą w instrukcji: temat rady wybierany z karty.
- **Wygląd:** tryb jasny/ciemny z przełącznikiem i sprawdzonym kontrastem, subtelne gwiazdy w tle.
