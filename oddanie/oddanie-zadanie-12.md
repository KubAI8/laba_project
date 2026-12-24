# Zadanie 12: Projekt końcowy. Agent, szkice odpowiedzi dla klienta

## Linki

- Aplikacja: https://agentnova.pl (zapasowo: https://laba-project-gamma.vercel.app)
- Repozytorium: https://github.com/KubAI8/laba_project
- Instrukcja uruchomienia: https://github.com/KubAI8/laba_project/blob/main/README.md
- Prezentacja i dokumenty: https://github.com/KubAI8/laba_project/tree/main/oddanie

## Misja

Agent pomaga osobie w małej firmie usługowej odpowiadać klientom: przygotowuje szkic odpowiedzi, podaje źródło z bazy wiedzy firmy i listę „Do weryfikacji”. Niczego nie wysyła sam.

## Kryteria i gdzie je widać

| Kryterium | Gdzie |
|---|---|
| Demo online i własna misja | agentnova.pl (po zalogowaniu; konto można założyć samemu) |
| Narzędzia, pamięć i RAG w jednym procesie | `app/api/agent/route.ts`: profil i notatki, `searchKnowledge`, `policzCene` w jednym przebiegu |
| Logowanie, izolacja, koszty | Supabase Auth i RLS; 50 wywołań/h, dzienny limit tokenów, limit 16 wywołań na zadanie |
| Repozytorium bez sekretów i instrukcja | README, `.env.example` (puste pola), `schema.sql` |
| Decyzje, ograniczenia, testy | `oddanie/prezentacja.pptx`, `oddanie/02_testy.md` |
| Karta feedbacku | niżej (bez partnera) |
| Poprawka z ponownym testem i wdrożeniem | niżej |

## Instrukcja uruchomienia (skrót)

Wymagania: Node.js 22+, konto Supabase, klucz OpenRouter.

```
git clone https://github.com/KubAI8/laba_project.git
cd laba_project
npm install
cp .env.example .env.local
```

1. W Supabase, w SQL Editor, uruchom `schema.sql`; włącz logowanie e-mailem.
2. Uzupełnij `.env.local` (tabela zmiennych w README).
3. `npm run dev`, aplikacja pod http://localhost:3000.
4. Administrator wgrywa dokumenty z `docs/baza-wiedzy/` przez `/upload`.
5. Testy: `npm test` i `npx tsc --noEmit -p .`

## Karta wzajemnego feedbacku

Nie miałem partnera, więc wzajemnego testu i feedbacku nie wykonałem. Pusta karta z zadaniami dla testującego: `oddanie/03_karta_feedbacku.md`. Błąd do poprawki znalazłem we własnych testach.

## Opis poprawki

**Błąd:** agent pomijał kwotę netto i VAT, mimo że klient o nie prosił, a baza wiedzy je zawiera.

**Przyczyna:** stawka VAT jest w innym fragmencie cennika niż cena, a instrukcja zabraniała podawać netto bez stawki.

**Zmiana:** commit `5e1251e`, `lib/chat-instructions.ts` i 4 testy w `tests/agent-vat-source.test.ts`.

**Ponowny test po wdrożeniu**, ten sam prompt:

| Pytanie | Przed | Po |
|---|---|---|
| 1 konsultacja | tylko 150 zł brutto | 150 zł brutto = 121,95 netto + 28,05 VAT |
| 6 konsultacji | 900 zł bez rozbicia | 900 zł brutto = 731,71 netto + 168,29 VAT |

**Dwie dalsze poprawki** (też z własnych testów, wdrożone i sprawdzone na żywo): szkic bez linków spoza bazy i porad zdrowotnych; spokojny, krótki szkic przy skargach. Szczegóły: `oddanie/04_opis_poprawki.md`.

## Testy i ograniczenia

- 779/779 testów automatycznych; część działa na atrapie bazy. Testy na żywo: `oddanie/02_testy.md`.
- Ograniczenia: brak limitu w dolarach, limit dzienny sprawdzany przed odpowiedzią, baza wiedzy i briefingi wspólne, persona nie wpływa na ton szkicu, instalacja od zera niesprawdzona.
