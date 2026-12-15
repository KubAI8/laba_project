# Agent: szkice odpowiedzi dla małej firmy usługowej

Aplikacja online: **https://agentnova.pl** (zapasowy adres: https://laba-project-gamma.vercel.app) · Repozytorium: https://github.com/KubAI8/laba_project

## Misja

Agent pomaga osobie, która w małej firmie usługowej odpowiada na wiadomości i maile klientów. Zamiast szukać w cenniku i regulaminie, liczyć VAT i pisać od zera, wkleja wiadomość klienta i dostaje:

- **szkic odpowiedzi** z kategorią sprawy (np. sales, support),
- **źródło** z bazy wiedzy firmy (tytuł dokumentu),
- **listę „Do sprawdzenia”** przed wysłaniem.

Agent niczego nie wysyła w imieniu firmy i nie zgaduje: ceny i zasady bierze wyłącznie z bazy wiedzy, a kwoty liczy narzędziem. Gdy w bazie nie ma odpowiedzi, mówi to wprost i przekazuje sprawę pracownikowi. Pełny opis: [PRODUKT.md](PRODUKT.md).

## Jak narzędzia, pamięć i RAG współpracują w jednym przebiegu

Jedna odpowiedź w czacie to jedno wywołanie `streamText` w [app/api/agent/route.ts](app/api/agent/route.ts):

| Element | Co robi | Gdzie |
|---|---|---|
| **Pamięć** | profil osoby (imię, preferencje, np. persona agenta) i notatki, zapisane na jej koncie; profil trafia do instrukcji przed każdą odpowiedzią | `lib/profile.ts`, `lib/notes.ts`, `lib/profile-tool.ts` |
| **RAG** | narzędzie `searchKnowledge`: pytanie → embedding → wyszukiwanie wektorowe (pgvector, funkcja `match_chunks`) w dokumentach firmy z `docs/baza-wiedzy/`; próg podobieństwa 0,50 | `lib/knowledge-tool.ts`, `lib/knowledge.ts`, `lib/knowledge-config.ts` |
| **Narzędzia** | m.in. `policzCene` (cena i VAT), `czas` i `dataZaDni` (terminy ofert), `waluty` (kurs NBP), `swietaWKraju`, `web_search`, `notatki`, `zapiszProfil` | `lib/price.ts`, `lib/current-time.ts`, `lib/nbp-rates.ts`, `app/api/agent/route.ts` |
| **Budżet zadania** | wspólny dla wszystkich narzędzi: najwyżej 6 kroków, 16 wywołań narzędzi i 60 s | `lib/agent-limits.ts`, `lib/chat-instructions.ts` |

Przykład: pytanie „Ile kosztuje 6 konsultacji?” uruchamia równolegle `searchKnowledge` (cena jednostkowa i stawka VAT z cennika), potem `policzCene` (kwoty), a ton i persona pochodzą z profilu zapisanego w pamięci.

## Logowanie, izolacja danych i koszty

- **Logowanie:** Supabase Auth (e-mail i hasło oraz Google). Każdy endpoint zaczyna od `requireSession()` (`lib/auth/user.ts`); bez sesji odpowiedź to 401.
- **Izolacja danych:** rozmowy, wiadomości, profil, notatki i wyniki misji czyta i zapisuje klient bazy **zalogowanej osoby** (`lib/auth/user-db.ts`: klucz publishable + token sesji). `user_id` wpisuje baza (`auth.uid()`), a polityki RLS oddają tylko własne wiersze. Aplikacja nie zna cudzego `user_id` i nie używa klucza secret do danych prywatnych. Zasady: [AGENTS.md](AGENTS.md).
- **Baza wiedzy jest wspólna dla firmy z założenia:** czyta ją serwer kluczem secret, a zmieniać mogą ją tylko administratorzy z `ADMIN_EMAILS`.
- **Kontrola kosztów:** limit wywołań na osobę na godzinę (`RATE_LIMIT_PER_HOUR`) i limit tokenów na osobę na dzień (`DAILY_TOKEN_LIMIT`), `lib/rate-limit.ts`; limity zadania opisane wyżej; koszt każdej odpowiedzi w centach dolara, np. „2.20¢” (OpenRouter podaje koszt w USD; `lib/cost.ts`, `lib/cost-format.ts`); panel `/admin/dashboard` z tokenami i kosztami.

Znane ograniczenia: dzienny limit tokenów jest sprawdzany przed odpowiedzią, więc jedna odpowiedź może go przekroczyć; nie ma limitu w dolarach; licznik błędnych logowań jest w pamięci procesu. Pełna lista: [AUDYT_BEZPIECZENSTWA.md](AUDYT_BEZPIECZENSTWA.md).

## Wymagania

- Node.js 22 lub nowszy i npm (testy uruchamiają pliki TypeScript bezpośrednio przez `node --test`; sprawdzone na Node 26)
- Konto [Supabase](https://supabase.com) (baza Postgres z rozszerzeniem `vector`, Auth)
- Konto [OpenRouter](https://openrouter.ai) z kluczem API
- Opcjonalnie: konto [Vercel](https://vercel.com) do wdrożenia

## Instalacja

```bash
git clone https://github.com/KubAI8/laba_project.git
cd laba_project
npm install
cp .env.example .env.local
```

### Baza danych (Supabase)

1. Utwórz projekt w Supabase.
2. W **SQL Editor** wklej i uruchom [schema.sql](schema.sql): 10 tabel, rozszerzenie `vector`, funkcja `match_chunks`, RLS i polityki. Plik pochodzi z eksportu działającej bazy. Starszy `baza.sql` to jego część. Zdjęcia profilowe wymagają jeszcze bucketu `avatars` w Storage (opis na końcu `schema.sql`).
3. W **Authentication → Providers** włącz logowanie e-mailem; opcjonalnie Google (Client ID i Secret wpisujesz w panelu Supabase, nie w kodzie).
4. W **Authentication → URL Configuration** dodaj adresy przekierowań: `http://localhost:3000/auth/callback` oraz `https://agentnova.pl/auth/callback`.

## Zmienne środowiskowe

Wszystkie są w [.env.example](.env.example) (puste pola, bez wartości). Wartości wpisujesz do `.env.local` lokalnie i w ustawieniach projektu na Vercelu.

| Zmienna | Do czego | Wymagana |
|---|---|---|
| `OPENROUTER_API_KEY` | klucz modelu (tylko serwer) | tak |
| `OPENROUTER_MODEL` | model czatu i analizy | tak |
| `OPENROUTER_EMBEDDING_MODEL` | model embeddingów bazy wiedzy (1536 wymiarów, np. `openai/text-embedding-3-small`) | tak (RAG) |
| `OPENROUTER_BRIEFING_MODEL` | model porannego briefingu; domyślnie `OPENROUTER_MODEL` | nie |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | logowanie i dane osoby | tak |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | baza wiedzy, licznik limitów, dziennik (tylko serwer, omija RLS) | tak |
| `ADMIN_EMAILS` | administratorzy, po przecinku | tak, dla panelu i importu bazy wiedzy |
| `RATE_LIMIT_PER_HOUR`, `DAILY_TOKEN_LIMIT` | limity na osobę (domyślnie 50 i 10000) | nie |
| `CRON_SECRET`, `WEBHOOK_SECRET` | sekrety automatów; wygeneruj: `npm run secret` | tak, dla briefingów i webhooka |
| `NEXT_PUBLIC_SITE_URL` | adres aplikacji (podglądy linków, mapa strony) | zalecana |
| `APP_URL` | tylko dla skryptu `npm run briefing:prod` | nie |

## Uruchomienie

```bash
npm run dev
```

Aplikacja działa pod http://localhost:3000. Pierwsze uruchomienie:

1. Zarejestruj konto na `/login`. Jeśli jego adres jest w `ADMIN_EMAILS`, zobaczysz panel `/admin`.
2. Wczytaj bazę wiedzy: dokumenty z [docs/baza-wiedzy](docs/baza-wiedzy) (cennik, regulamin, promocje, FAQ) importuje administrator (strona `/upload` albo `POST /api/knowledge/ingest`). Import tworzy fragmenty i embeddingi. Uwaga: pliki w `docs/baza-wiedzy/` to zestaw demonstracyjny do odtworzenia projektu; w działającej aplikacji baza zawiera inne dokumenty („Cennik Studio Nova”, „Regulamin Studio Nova”, „FAQ Studio Nova”, „Promocje i zachęty”) wgrane przez `/upload`. Nie uruchamiaj importu na tej bazie, bo dołoży drugi zestaw dokumentów.
3. Wyślij w czacie: „Ile kosztuje 6 konsultacji?”.

### Paleta poleceń

Skrót **⌘K** (na Macu) albo **Ctrl K** (gdzie indziej) otwiera paletę poleceń (`app/command-palette.tsx`, lista poleceń w `lib/palette.ts`). Pozwala po wpisaniu kilku liter przejść do czatu, historii rozmów, bazy wiedzy, Triage, misji, briefingów i profilu, wrócić do wcześniejszej rozmowy po jej tytule, zacząć nową rozmowę, zmienić motyw, włączyć lub wyłączyć ruch tła i wylogować się.

### Testy

```bash
npm test
npx tsc --noEmit -p .
```

## Wdrożenie (Vercel)

1. Zaimportuj repozytorium w Vercelu (framework: Next.js).
2. W **Settings → Environment Variables** dodaj zmienne z tabeli wyżej.
3. Każdy push na `main` wdraża aplikację. Poranny briefing uruchamia harmonogram z [vercel.json](vercel.json) (`/api/cron/morning`, dni robocze, 8:00 UTC) z nagłówkiem `Authorization: Bearer <CRON_SECRET>`.
4. Własną domenę dodaj w **Settings → Domains** i ustaw `NEXT_PUBLIC_SITE_URL` na jej adres. Dodaj też adres do przekierowań w Supabase.

## Bezpieczeństwo repozytorium

Klucze i hasła nie są przechowywane w repozytorium: `.env.local` jest w `.gitignore`, a `.env.example` ma puste pola. Klucz `SUPABASE_SECRET_KEY` i `OPENROUTER_API_KEY` są używane tylko po stronie serwera.

## Struktura

- `app/`: strony i endpointy (`app/api/agent` to agent)
- `lib/`: logika (narzędzia, limity, logowanie, baza wiedzy)
- `docs/baza-wiedzy/`: dokumenty firmy dla RAG
- `tests/`: testy (`node --test`)
- `AGENTS.md`, `AUDYT_BEZPIECZENSTWA.md`: zasady dostępu do danych i przegląd bezpieczeństwa
