# Zadanie domowe 9 — Automatyczna praca agenta: poranny briefing, cron i webhook

## Linki

- **Kod (GitHub):** https://github.com/KubAI8/laba_project
- **Commit z końcową pracą:** https://github.com/KubAI8/laba_project/commit/79495b2
- **Wcześniejsze commity:** [briefing i endpoint crona](https://github.com/KubAI8/laba_project/commit/5271f72) · [dni wolne i harmonogram](https://github.com/KubAI8/laba_project/commit/38a1aed) · [jeden briefing dziennie, czas polski](https://github.com/KubAI8/laba_project/commit/db5c1cb) · [webhook i strona Briefingi](https://github.com/KubAI8/laba_project/commit/34b54a2)
- **Ten dokument w repozytorium:** https://github.com/KubAI8/laba_project/blob/main/docs/zadanie-domowe-9.md
- **Aplikacja (Vercel):** https://laba-project-gamma.vercel.app/briefings

## Zadanie 9 — kryteria i gdzie je widać

| Kryterium | Pkt | Co jest zrobione | Gdzie |
|---|---|---|---|
| Briefing z zapisem i widokiem historii | 4 | pogoda w Warszawie, kursy EUR i USD (NBP, z datą tabeli), dni wolne, 3 wiadomości o AI i krótkie podsumowanie modelu; zapis w tabeli `briefings`; strona `/briefings` z rozwijaną listą (czas polski, wyzwalacz, status) | `lib/briefing.ts`, `lib/briefing-config.ts`, `app/briefings/page.tsx` |
| Rzeczywiste wywołanie z harmonogramu | 3 | Vercel Cron `0 8 * * 1-5` (9:00 czasu polskiego zimą, w dni robocze); 11.12 briefing powstał sam o 09:57 | `vercel.json`, `app/api/cron/morning/route.ts` |
| Webhook z kontrolą dostępu i obsługą powtórzeń | 3 | `POST /api/webhook` z sekretem w nagłówku (zły = 401, przed bazą i modelem); to samo `event_id` daje jeden wpis, także przy dwóch wywołaniach naraz (unikalny indeks w bazie) | `app/api/webhook/route.ts`, `lib/webhook.ts`, `baza.sql` |
| Dowody prób i obsługa błędu | 2 | złe dane = 400 z nazwą pola; awaria jednego źródła = status „częściowy” z listą braków; awaria wszystkich = status „błąd” bez wywołania modelu | tabela testów niżej |

## Dowód: briefing z harmonogramu

Wpis z 11.12.2026, 09:57, wyzwalacz `cron`, status `ok`. Nikt go nie klikał.

![Briefing z harmonogramu, 11.12.2026 09:57](zadanie-domowe-9/cron-sam-2026-12-11.png)

Harmonogram w panelu Vercel (zrzut z 10.12):

![Cron w panelu Vercel](zadanie-domowe-9/cron-vercel.png)

## Praca domowa — scenariusz

Agent pracuje bez człowieka na dwa sposoby:

1. **Z zegara:** w dni robocze Vercel wywołuje `/api/cron/morning`, agent zbiera dane, pisze odprawę dla zespołu i zapisuje ją w bazie. Drugie wywołanie tego samego dnia nie tworzy kopii.
2. **Ze zdarzenia:** inny system wysyła na `/api/webhook` opinię klienta albo nową rezerwację, a agent przygotowuje notatkę: co się stało, jak pilne to jest i co zrobić. Niczego nie wysyła na zewnątrz.

### Dwa zdania opisu na czat kursu

> Mój agent w dni robocze sam przygotowuje poranną odprawę (pogoda, kursy EUR i USD, dni wolne, nowinki o AI) przez Vercel Cron, a historię widać na stronie /briefings.
> Dodałem też webhook z sekretem, który z opinii klienta lub rezerwacji robi notatkę dla człowieka i nie tworzy drugiego wpisu dla tego samego zdarzenia.

## Wyniki testów (10–11.12.2026, prawdziwy model)

| # | Test | Wynik |
|---|---|---|
| 1 | Briefing na produkcji (`npm run briefing:prod`) | ✅ 200, status „ok”, wszystkie sekcje |
| 2 | Symulowana awaria kursów NBP | ✅ status „częściowy”, „Brakuje: kursu EUR, kursu USD”, model nie podał żadnego kursu |
| 3 | Symulowana awaria kalendarza świąt | ❌ status „częściowy”, ale model zmyślił dzień tygodnia → po poprawce ✅ |
| 4 | Webhook: opinia o pękniętym kubku (`npm run webhook:test`) | ✅ 200, notatka z pilnością „wysoki”, nic nie wysłane |
| 5 | Webhook ze złym sekretem (`webhook:test:bad-secret`) | ✅ 401, brak nowego wpisu |
| 6 | Zdarzenie bez pola `type` (`webhook:test:bad-data`) | ✅ 400 „Brak pola „type” albo ma zły typ”, brak nowego wpisu |
| 7 | To samo zdarzenie dwa razy naraz (`webhook:test:repeat`) | ✅ jedno „ok”, drugie „powtórka” |
| 8 | Nowa rezerwacja na sobotę (`webhook:test:rezerwacja`) | ❌ błąd w skrypcie testowym → po poprawce ✅ 200 z ostrzeżeniem o weekendzie |
| 9 | Strona `/briefings` | ✅ lista z etykietami, treść rozwija się po kliknięciu |
| 10 | Wywołanie z harmonogramu (11.12) | ✅ wpis `cron`, 09:57, status „ok” |

![Historia briefingów z rozwiniętym wpisem](zadanie-domowe-9/historia-briefing.png)

![Notatka z webhooka na liście](zadanie-domowe-9/historia-lokalnie.png)

Uwaga: wpisy `cron` z 10.12 to ręczne testy sprzed poprawki oznaczania wyzwalacza. Dowodem z harmonogramu jest wpis z 11.12.

## Zapis z terminala: zły sekret i powtórka (11.12, 15:18)

![Webhook: 401 przy złym sekrecie i powtórka tego samego zdarzenia](zadanie-domowe-9/webhook-401-powtorka.png)

```
$ npm run webhook:test:bad-secret
Status: 401
Brak dostępu.
Dobrze: wywołanie odrzucone.

$ npm run webhook:test:repeat
Wysyłam dwa razy naraz zdarzenie evt-1796998707655…

--- Wywołanie 1
Status: 200
Wyzwalacz: webhook | status: ok | godzina: 2026-12-11 15:18 (Europe/Warsaw, UTC+1)
Zdarzenie: nowa_opinia (evt-1796998707655), 2026-12-11 15:18 (Europe/Warsaw, UTC+1)
(…notatka: co się stało, pilność „wysoki”, propozycja; „nic nie zostało wysłane”)

--- Wywołanie 2
Status: 200
Wyzwalacz: webhook | status: powtórka | godzina: 2026-12-11 15:18 (Europe/Warsaw, UTC+1)
To powtórka: zdarzenie evt-1796998707655 już było, nie tworzę drugiego wpisu.
```

## Co wyszło w testach i co poprawiłem

| Problem | Poprawka |
|---|---|
| Prasówka pokazywała wiadomości niezwiązane z AI (np. o bagażu w samolotach) | nowe zapytanie do Google News |
| Ręczne wywołania zapisywały się jako `cron` | `cron` tylko wtedy, gdy Vercel doda swój nagłówek, w innym razie `ręcznie` |
| Przy braku danych o świętach model zmyślał dzień tygodnia | listę tematów układa kod tylko z tego, co się pobrało |
| Skrypt testu rezerwacji używał danych przed ich zdefiniowaniem | poprawiona kolejność |
| Vercel zablokował wdrożenie, bo commit miał nierozpoznanego autora | ustawiony autor gita |

## Testy automatyczne

**717 / 717 przechodzi** (`npm test`, stan z 11.12). Dla tego zadania:

- `tests/briefing.test.ts` — źródła, statusy, czas polski, jeden briefing z crona dziennie, sekret,
- `tests/webhook.test.ts` — kształt zdarzenia, powtórki, rezerwacja, odrzucenie przed bazą i modelem,
- `tests/briefings-page.test.ts` — dostęp tylko po zalogowaniu, 20 ostatnich wpisów.

## Krótki opis zmian (do oddania)

- **Poranny briefing:** `GET /api/cron/morning` za sekretem; dane z Open-Meteo, NBP, Nager.Date i Google News; podsumowanie modelu trzymane osobno od danych źródłowych.
- **Harmonogram:** Vercel Cron w dni robocze; w bazie czas UTC, na ekranie polski.
- **Webhook:** `POST /api/webhook` za osobnym sekretem, sprawdzanie danych, powtórki po `event_id`, drugi typ zdarzenia `nowa_rezerwacja`.
- **Historia:** strona `/briefings` i link w menu.
