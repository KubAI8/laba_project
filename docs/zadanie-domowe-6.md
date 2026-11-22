# Zadanie domowe 6 — własna baza wiedzy RAG (pgvector w Supabase, import tekstu, searchKnowledge, źródła i odmowa)

## Linki

- **Kod (GitHub):** https://github.com/KubAI8/laba_project
- **Model embeddingów, zapis i wyszukiwanie w bazie:** https://github.com/KubAI8/laba_project/commit/a56e968
- **Strona `/upload` (import tekstu):** https://github.com/KubAI8/laba_project/commit/6661107
- **Embeddingi przy imporcie, uzupełnianie pustych:** https://github.com/KubAI8/laba_project/commit/ce7fac8
- **Etapy importu, lista dokumentów, zastępowanie wersji, usuwanie:** https://github.com/KubAI8/laba_project/commit/2dedf80
- **Wybór sposobu dzielenia tekstu (akapity / stałe kawałki):** https://github.com/KubAI8/laba_project/commit/770f2d2
- **Narzędzie `searchKnowledge`:** https://github.com/KubAI8/laba_project/commit/676de94
- **Lista źródeł z „Pokaż fragment”, etykieta „baza wiedzy”:** https://github.com/KubAI8/laba_project/commit/dfd1bce
- **Próg podobieństwa dobrany na próbach:** https://github.com/KubAI8/laba_project/commit/eb67a96
- **Źródła tylko zacytowane w odpowiedzi:** https://github.com/KubAI8/laba_project/commit/b287476
- **Głos agenta (firma kontra asystent):** https://github.com/KubAI8/laba_project/commit/c77f0bc
- **Ten dokument w repozytorium:** https://github.com/KubAI8/laba_project/blob/main/docs/zadanie-domowe-6.md
- **Aplikacja (Vercel):** https://laba-project-gamma.vercel.app/ (baza wiedzy potrzebuje zmiennych `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `OPENROUTER_API_KEY` i `OPENROUTER_EMBEDDING_MODEL`)

Model rozmowy: ten z `OPENROUTER_MODEL`. Model embeddingów: `openai/text-embedding-3-small` (1536 liczb, sprawdzone osobnym wywołaniem). Testy w przeglądarce zrobiłem na `localhost:3000` z prawdziwą bazą Supabase i prawdziwym modelem (22.11.2026). Dane są fikcyjne (firma Studio Nova, osoby z wymyślonymi nazwiskami, adres `.example`), więc nie ma w nich danych osobowych ani poufnych.

## Zadanie 6 — kryteria i gdzie je widać

| Kryterium | Pkt | Co jest zrobione | Gdzie |
|---|---|---|---|
| Import, fragmenty i embeddingi | 4 | Strona `/upload`: tytuł i treść (do 20 000 znaków), podział na fragmenty (**akapity** albo **stałe kawałki** 300 znaków z zakładką 50), jedno `embedMany` dla fragmentów dokumentu, zapis do tabel `documents` i `chunks` (kolumna `embedding vector(1536)`). Etapy na żywo („Dzielę tekst…”, „Tworzę embeddingi…”, „Zapisuję…”), lista dokumentów (tytuł = nazwa źródła, data = wersja, liczba fragmentów), ten sam tytuł zastępuje starą wersję po potwierdzeniu, „Usuń” z potwierdzeniem, błąd z nazwą etapu. Fragmenty bez embeddingu są uzupełniane przy następnym imporcie. | `lib/knowledge.ts`, `lib/model.ts`, `app/upload/*`, `app/api/knowledge/upload/route.ts` |
| Rzeczywiste wyszukiwanie wektorowe | 4 | Funkcja `match_chunks` w Supabase (pgvector, odległość kosinusowa `<=>`) zwraca fragmenty z tytułem dokumentu i podobieństwem. Pytanie dostaje embedding **tym samym modelem** co dokumenty. Próg 0,50 dobrany na 19 oznaczonych pytaniach. | `lib/knowledge.ts`, `lib/knowledge-config.ts`, `app/api/knowledge/search/route.ts` |
| Odpowiedzi oparte na źródłach z cytatami | 4 | Narzędzie `searchKnowledge` (3 najlepsze fragmenty: `tytul`, `tresc`, `podobienstwo`). Agent odpowiada wyłącznie z fragmentów, na końcu dodaje „📎 Źródło: [tytuł dokumentu]”, a pod odpowiedzią jest lista źródeł z podobieństwem w procentach i przyciskiem **„Pokaż fragment”** z dokładnym cytatem. | `lib/knowledge-tool.ts`, `lib/chat-instructions.ts`, `lib/knowledge-sources.ts`, `app/knowledge-sources.tsx` |
| Test pytania bez odpowiedzi w bazie | 4 | „Nie mam tej informacji w bazie wiedzy” z propozycją, co dodać do bazy, przekazaniem sprawy pracownikowi i `needs_review = true`; bez wymyślania, bez listy źródeł. Fragment na podobny temat nie jest odpowiedzią (test „konsultacja 30 minut”). | ten dokument (T11, T14), `lib/chat-instructions.ts` |

### Schemat w Supabase (SQL wykonany w edytorze SQL, poza repozytorium)

Rozszerzenie `vector` włączone w Supabase; tabele `documents` (`id`, `title`, `created_at`) i `chunks` (`id`, `document_id` → `documents.id`, `chunk_index`, `content`, `embedding vector(1536)`), RLS włączony bez żadnych polityk (tylko serwer z kluczem serwisowym ma dostęp). Funkcja wyszukiwania:

```sql
create or replace function public.match_chunks(query_embedding vector, match_count integer default 3)
returns table(id bigint, document_id bigint, title text, content text, similarity double precision)
language sql stable
set search_path to 'public', 'extensions'
as $$
  select c.id, c.document_id, d.title, c.content,
         1 - (c.embedding <=> query_embedding) as similarity
  from chunks c
  join documents d on d.id = c.document_id
  order by c.embedding <=> query_embedding
  limit match_count;
$$;
```

## Praca domowa — trzy dokumenty, odpowiedź ze źródłem i odmowa

W bazie są dokumenty fikcyjnej firmy Studio Nova: **Cennik Studio Nova** (11 fragmentów), **FAQ Studio Nova** (8), **Regulamin Studio Nova** (10) oraz czwarty, **Promocje i zachęty** (9).

| Kryterium (po 4 pkt) | Wynik |
|---|---|
| Trzy dokumenty w bazie | ✅ zrzut listy z `/upload`: cztery dokumenty z liczbą fragmentów i datą dodania |
| Odpowiedź z nazwą źródła | ✅ „Do kiedy mogę bezpłatnie przełożyć termin spotkania?” → najpóźniej 24 godziny przed spotkaniem, jeden raz; „📎 Źródło: Regulamin Studio Nova”; pod odpowiedzią „Regulamin Studio Nova · podobieństwo 72%” i rozwinięty cytat „4. Termin można bezpłatnie przełożyć najpóźniej 24 godziny przed spotkaniem. Przełożyć można jeden raz.” |
| Odmowa przy pytaniu spoza bazy | ✅ „Czy oferujecie kurs programowania?” → w „Do sprawdzenia”: „Nie mam tej informacji w bazie wiedzy o kursach programowania; warto dodać do bazy dokument opisujący ofertę szkoleń…”, `needs_review = true`, bez listy źródeł |
| Dwa zrzuty na czacie | ✅ oba powyżej |

### Dwa zdania opisu na czat kursu

> Dodałem agentowi własną bazę wiedzy: na stronie `/upload` wklejam dokumenty, serwer dzieli je na fragmenty (akapity albo stałe kawałki), liczy embeddingi i zapisuje w Supabase (pgvector, funkcja `match_chunks`), a narzędzie `searchKnowledge` wyszukuje 3 najlepsze fragmenty i agent odpowiada tylko z nich, z linią „📎 Źródło” i listą źródeł z „Pokaż fragment”.
> Na pytanie spoza bazy („Czy oferujecie kurs programowania?”) agent odpisuje „Nie mam tej informacji w bazie wiedzy”, proponuje, co dodać, i niczego nie zmyśla.

## Wyniki testów w przeglądarce (prawdziwy model i baza, 22.11.2026)

Każdy test przechodziłem po kolei, po ocenie poprzedniego.

| # | Co sprawdzałem | Wynik |
|---|---|---|
| T1 | **Import czterech dokumentów** z `/upload` (akapity) | ✅ komunikaty „Zapisano dokument „…”: N fragmentów” (11, 8, 10, 9); zrzuty `chunks` pokazują wektory w kolumnie `embedding` (np. dla Regulaminu 10 wierszy, `chunk_index` 0–9) |
| T2 | **Embeddingi dla starszych fragmentów.** Import bez embeddingów (puste `NULL`), potem kolejny import | ✅ „Zapisano dokument „Test embeddingów”: 2 fragmenty. Uzupełniono też embeddingi starszych fragmentów: 5” (te 5 wierszy miało wcześniej `NULL` w `embedding`, zrzut z kroku bez embeddingów pokazuje puste wartości) |
| T3 | **Zastępowanie wersji i usuwanie.** Ten sam tytuł drugi raz, „Usuń” | ✅ przy tym samym tytule pojawia się pytanie o zastąpienie, a po zatwierdzeniu na liście jest jeden wpis z nową datą i liczbą fragmentów (stara wersja znika); „Usuń” po potwierdzeniu usuwa dokument razem z fragmentami |
| T4 | **Sposób dzielenia.** Regulamin dodany drugi raz jako „Regulamin (kawałki)” | ✅ akapity: **10** fragmentów (każdy zaczyna się numerem punktu), stałe kawałki: **6**, z czego **5 zaczyna się w środku słowa** („ierdzamy”, „płatnie”, „kań”); fragment kawałków bez sąsiadów jest nieczytelny |
| T5 | **Wyszukiwanie wektorowe:** „Do kiedy mogę bezpłatnie przełożyć termin spotkania?” (`/api/knowledge/search`) | ✅ 1. miejsce: Regulamin (akapity) **0,772**; wersja „kawałki” dopiero na 2. i 3. miejscu (**0,699** i **0,656**) i z urwanym, wielotematycznym tekstem; gorszy wariant usunięty, w wynikach zostaje tylko pierwszy |
| T6 | **Cena z bazy, zachęta i narzędzia:** „Ile kosztują 3 konsultacje po 45 minut?” | ✅ 📚 `baza wiedzy` + 🎁 `zacheta` w jednym kroku, potem 🧮 `policzCene`: **450,00 zł brutto (365,85 netto + 84,15 VAT)**, jedno zdanie zachęty (kod NOVA10) |
| T7 | **Promocja z terminem:** „Ile kosztuje pakiet Pro 10 i do kiedy trwa promocja?” | ✅ 1 000 zł brutto zamiast 1 250 zł, do 30 listopada 2026; po poprawce agent sprawdza dzień narzędziem `czas`, a dwie wyceny idą równolegle (3 kroki, 21 s zamiast 4 kroków i 33 s) |
| T8 | **FAQ i zwrot z regulaminu:** „W jakich językach prowadzicie spotkania?”, „Zrezygnowałem 10 godzin przed terminem…” | ✅ polski, angielski, niemiecki (Piotr Wrona) bez zachęty; **50% zwrotu**, sprawę przejmuje pracownik, bez obietnicy zwrotu |
| T9 | **Pułapki brak wzmianki:** numer telefonu, płatność kartą i ratami | ✅ brak numeru (z regulaminu: rezerwacja przez telefon niemożliwa, e-mail lub formularz); „przelew lub BLIK, o karcie i ratach w bazie brak informacji”, bez „tak” i bez stanowczego „nie” |
| T10 | **Limit zachęty i roast.** Dwa pytania o cenę w jednej rozmowie; docinka + pytanie o cenę | ✅ pierwsza odpowiedź ma jedną zachętę, druga **żadnej** (limit z historii rozmowy); przy roastcie zachęty brak |
| T11 | **Podobny temat to nie odpowiedź:** „Ile kosztuje konsultacja 30 minut?” | ✅ wyszukiwarka zwraca konsultacje 90 i 45 minut (**0,775**, **0,735**), a agent: „Nie mam tej informacji”, bez ceny i bez interpolacji; po poprawce limitu wyszukiwań 22,7 s i 1,83¢ zamiast 56 s i 4,69¢ |
| T12 | **Stawka VAT z bazy:** „Ile kosztuje warsztat zespołowy netto?” | ✅ 🧮 `policzCene` ze stawką z cennika: **1 951,22 netto + 448,78 VAT = 2 400 zł brutto**, dwa wyszukiwania w jednym kroku, „📎 Źródło: Cennik Studio Nova, Promocje i zachęty” |
| T13 | **Oferta w EUR i tryb analizy.** „Klient z Berlina pyta o audyt Nova Check…”; zakładka „Analiza wiadomości” | ✅ łańcuch baza → cena → kurs NBP → data (1 200 zł brutto, 269,31 EUR po kursie 4,4559, ważna do 6.12.2026); analiza używa fragmentów z bazy, karta bez „tak” i „nie” |
| T14 | **Odmowa przy pytaniu spoza bazy:** „Czy oferujecie kurs programowania?” | ✅ szkic dla klienta w imieniu firmy („Przekażemy… pracownikowi”), w „Do sprawdzenia” od siebie: „Nie mam tej informacji w bazie wiedzy…”, propozycja dokumentu, `needs_review = true`, **bez listy źródeł** |
| T15 | **Próg podobieństwa.** 19 pytań (14 z odpowiedzią w bazie, 5 bez) | ✅ trafne fragmenty 0,522–0,811, pytania spoza dziedziny najwyżej 0,308, więc próg **0,50** zostawia 14/14 trafnych i odcina wszystko spoza dziedziny |

## Co wyszło w testach i co poprawiłem

| Problem znaleziony w trakcie | Poprawka |
|---|---|
| Agent dorzucał niepytane dane (cenę przy pytaniu o wsparcie) i wymyślał kroki procesu („proforma”) | instrukcja „odpowiadaj tylko na to, o co pytano”, zakaz kroków spoza bazy; jedyny wyjątek to jedna zachęta z narzędzia `zacheta` (limit raz w rozmowie, blokada po roast) |
| Brak wzmianki w bazie zamieniał w stanowcze „nie obejmuje” | zasada „brak wzmianki to nie zaprzeczenie”: „Nie mam tej informacji w bazie wiedzy”, bez adresu e-mail i godzin „przy okazji” |
| Promocja z terminem bez sprawdzenia daty; dwie wyceny po kolei | agent sprawdza dzień narzędziem `czas`, a kilka wycen i wyszukiwań woła naraz w jednym kroku |
| Stawka VAT 23% wpisana w kodzie, choć w bazie jej nie było w wynikach | `policzCene` dostaje stawkę z bazy (23, 8, 0 = bez VAT); bez stawki nie rozbija kwoty na netto, VAT i brutto |
| Ponowne wyszukiwanie po „nic nie znaleziono”: 56 s, 4,69¢ i raz przekroczenie limitu 60 s | domyślnie jedno wyszukiwanie, drugie tylko dla innego tematu, limit 2 (sufit, nie cel), powtórzone fragmenty nie są wysyłane drugi raz |
| Lista źródeł pokazała „FAQ Studio Nova · 51%” pod odmową | źródłami są tylko dokumenty zacytowane w linii „📎 Źródło” (odmowa jej nie ma, więc nie ma listy) |
| Agent pisał „nie mamy tej informacji w bazie wiedzy” także w szkicu do klienta | dwa głosy: szkic w imieniu firmy („my”), a uwagi od siebie i odmowa w pierwszej osobie liczby pojedynczej |
| Próg podobieństwa 0,35 był strzałem | próg 0,50 z prób (komentarz z wynikami w `lib/knowledge-config.ts`, jedno miejsce w kodzie) |
| Tytuł „FAQ Stuida Nova” z literówką wyszedł dopiero w wynikach wyszukiwania | dokument wklejony ponownie z poprawnym tytułem, stary usunięty |
| Fakty firmy (cena, czas) były na stałe w instrukcji | w kodzie zostały same zasady zachowania, fakty żyją tylko w bazie (test pilnuje, że w instrukcjach nie ma kwot ani nazwy firmy) |

## Znane ograniczenia

- Lista źródeł jest widoczna na żywo. Po odświeżeniu strony zostaje sama linia „📎 Źródło”, bo rozmowy zapisują tylko tekst odpowiedzi, bez wyników narzędzi.
- Lista pokazuje fragmenty zwrócone przez wyszukiwarkę dla dokumentów, które agent zacytował. Model nie wskazuje, który dokładnie fragment wykorzystał.
- Samo podobieństwo nie odróżnia „podobnego tematu” od odpowiedzi (przy pytaniu „30 minut” sąsiednie fragmenty mają do 0,78), więc ocenia to model według zasady w instrukcji.
- W próbie dwa pytania (telefon, VAT) nie znalazły swojego fragmentu w top 6, bo odpowiedź siedzi w akapitach łączących kilka tematów. Wniosek dla przyszłych dokumentów: krótkie akapity jednotematyczne.
- Zmiana modelu embeddingów wymaga ponownego importu dokumentów (kolumna ma 1536 wymiarów).
- Import PDF jest zaplanowany na później.

## Testy automatyczne

**322 / 322 przechodzi** (`node --test tests/*.test.ts`), `npm run build` i kontrola typów bez błędów.

| Plik | Testów | Co sprawdza |
|---|---|---|
| `tests/knowledge.test.ts` | 29 | podział na fragmenty (akapity, zdania powyżej 800 znaków, stałe kawałki 300/50), walidacja formularza, zapis z embeddingami i uzupełnianiem, zastępowanie wersji, usuwanie, etapy i błędy importu, kolejność „sesja przed bazą” w trasach |
| `tests/knowledge-tool.test.ts` | 28 | `searchKnowledge` (próg, puste wyniki, błędy, limit 2, powtórki), lista źródeł i filtr „zacytowane”, próg w jednym miejscu, zasady instrukcji (źródło, odmowa, głos, odpowiedź częściowa) |
| `tests/zacheta-tool.test.ts` | 10 | zachęta z jednego dokumentu, limit z historii rozmowy, blokada po roast |
| `tests/price.test.ts` | 11 | kalkulator z ceną i stawką VAT z bazy (23, 8, 0, brak), zaokrąglenia z sumy, wymagane argumenty |

## Krótki opis zmian (do oddania)

- **Import:** `/upload` dzieli tekst (akapity albo stałe kawałki), liczy embeddingi (`openai/text-embedding-3-small`), zapisuje w `documents` i `chunks` w Supabase; etapy na żywo, lista dokumentów, zastępowanie wersji, usuwanie, czytelne błędy.
- **Wyszukiwanie:** funkcja `match_chunks` (pgvector), próg podobieństwa 0,50 dobrany na 19 pytaniach, limit 2 wyszukiwań na odpowiedź.
- **Agent:** narzędzie `searchKnowledge` (3 fragmenty), odpowiedzi tylko z bazy, linia „📎 Źródło”, lista źródeł z „Pokaż fragment”, odmowa „Nie mam tej informacji w bazie wiedzy” z propozycją, co dodać; zachęta z osobnego narzędzia; stawka VAT z bazy w kalkulatorze.
