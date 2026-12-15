# Zadanie domowe 11 — Przygotowanie produktu (Agent: szkice odpowiedzi dla klientów)

## Linki

- **Kod (GitHub):** https://github.com/KubAI8/laba_project
- **Commit z kodem (stan oddany):** https://github.com/KubAI8/laba_project/commit/8b5745a
- **Commity z główną pracą:** strona powitalna https://github.com/KubAI8/laba_project/commit/8027255 · panel administratora https://github.com/KubAI8/laba_project/commit/2c75083 · wykończenie (ikona, podgląd linku, manifest, motywy) https://github.com/KubAI8/laba_project/commit/3915192
- **Ten dokument w repozytorium:** https://github.com/KubAI8/laba_project/blob/main/docs/zadanie-domowe-11.md
- **Aplikacja (własna domena, HTTPS):** https://agentnova.pl (landing `/`, rolka `/rolka`, logowanie `/login`, panel `/admin/dashboard`)

## Zadanie 11 — kryteria i gdzie je widać

| Kryterium | Co jest zrobione | Gdzie |
|---|---|---|
| Landing i CTA — 2 pkt | Strona powitalna dla gości z hasłem „Szkic odpowiedzi dla klienta, gotowy do sprawdzenia.”, przykładem rozmowy, sekcjami (problem, w czym agent pomaga, trzy kroki) i przyciskiem **„Zacznij za darmo”**, który prowadzi do rejestracji (`/login?konto=nowe`). Dodatkowo 15-sekundowa rolka `/rolka`. | `https://agentnova.pl/`, `app/landing/`, `lib/landing.ts` |
| Dashboard: użytkownicy, rozmowy, tokeny i koszty — 3 pkt | `/admin/dashboard`: cztery kafelki (użytkownicy, rozmowy, tokeny wejściowe i wyjściowe, koszty) i cztery wykresy Recharts dzień po dniu, przełącznik 7 / 30 dni. Osobno `/admin/users` (tabela z blokadą kont) i `/admin/security` (limity, alerty, logi). Tylko dla adresów z `ADMIN_EMAILS`, sprawdzane na serwerze. | `app/admin/`, `lib/admin-stats.ts`, `lib/admin-data.ts`, `baza.sql` |
| Domena i HTTPS — 2 pkt | Własna domena **agentnova.pl** (rekordy A i CNAME wskazują na Vercel), certyfikat Let's Encrypt, HSTS, przekierowania `http` → `https` i `www` → `agentnova.pl`. Logowanie przez Google i e-mailem działa na nowej domenie. | Vercel → Domains, Supabase → URL Configuration, Google Cloud → OAuth |
| og:image, favicon, PWA i oba motywy — 3 pkt | Obraz podglądu linku 1200×630 z hasłem ze strony powitalnej, favicony 32/192/512 i `apple-touch-icon`, manifest PWA (`standalone`, ikony 192 i 512), motyw jasny i ciemny z przełącznikiem w menu konta, kontrast tekstu ≥ 4,5:1 (tytuł ≥ 3:1). | `app/opengraph-image.tsx`, `app/icon.tsx`, `app/manifest.ts`, `app/layout.tsx`, `lib/theme.ts`, `app/nexus.css` |

## Praca domowa — oddanie

Do oddania: link do kodu i commita (wyżej), wynik testu (opis i zrzuty poniżej) i krótki opis zmian.

**Dwa zdania na czat kursu:** Agent ma teraz publiczny landing z przyciskiem „Zacznij za darmo”, panel administratora z wykresami użytkowników, rozmów, tokenów i kosztów oraz własną domenę agentnova.pl z HTTPS, obrazem podglądu linku, faviconem, manifestem PWA i spójnym motywem jasnym oraz ciemnym. Wszystko sprawdziłem na działającej stronie (zrzuty w `docs/zadanie-domowe-11/`), a przy okazji poprawiłem kontrast etykiety „Do weryfikacji” i tytułu w jasnym motywie.

## Wyniki testów w przeglądarce

Testy wykonane na produkcji, `https://agentnova.pl`, 14–15.12.2026. Panel administratora oglądałem po zalogowaniu się przez właściciela konta.

| # | Test | Wynik | Dowód |
|---|---|---|---|
| 1 | Landing dla gościa i przycisk CTA: hasło, opis, przycisk „Zacznij za darmo”; kliknięcie otwiera `/login?konto=nowe` z zakładką „Załóż konto” | ✅ | [01a-landing-gora-ciemny.png](https://github.com/KubAI8/laba_project/blob/main/docs/zadanie-domowe-11/01a-landing-gora-ciemny.png), [01b-cta-rejestracja-ciemny.png](https://github.com/KubAI8/laba_project/blob/main/docs/zadanie-domowe-11/01b-cta-rejestracja-ciemny.png) |
| 2 | Dashboard: cztery kafelki i cztery wykresy, przełącznik 7 / 30 dni; strony użytkowników (7 kont, 9 kolumn, sortowanie i szukanie) i bezpieczeństwa | ✅ | [02b-dashboard-wykresy-30-dni.jpg](https://github.com/KubAI8/laba_project/blob/main/docs/zadanie-domowe-11/02b-dashboard-wykresy-30-dni.jpg), [02c-dashboard-wykresy-7-dni.jpg](https://github.com/KubAI8/laba_project/blob/main/docs/zadanie-domowe-11/02c-dashboard-wykresy-7-dni.jpg) |
| 3 | Domena i HTTPS: rekord A `216.198.79.1`, CNAME `www`, certyfikat Let's Encrypt ważny do 14.03.2027, HSTS, `http` → `https` (308), `www` → `agentnova.pl` (308) | ✅ | wynik poleceń `dig`, `openssl s_client`, `curl -I` (poniżej) |
| 4 | og:image, favicon, manifest: tagi `og:image` (pełny adres https), `twitter:card`, favicony 32/192/512, `apple-touch-icon`, manifest JSON, wszystkie pliki odpowiadają 200 jako PNG | ✅ | [04a-og-image.png](https://github.com/KubAI8/laba_project/blob/main/docs/zadanie-domowe-11/04a-og-image.png), [04b-ikona-512.png](https://github.com/KubAI8/laba_project/blob/main/docs/zadanie-domowe-11/04b-ikona-512.png) |
| 5 | Oba motywy: landing i logowanie w jasnym i ciemnym motywie, po poprawce tytułu | ✅ (po poprawce) | [05a-landing-jasny.png](https://github.com/KubAI8/laba_project/blob/main/docs/zadanie-domowe-11/05a-landing-jasny.png), [05b-logowanie-jasny.png](https://github.com/KubAI8/laba_project/blob/main/docs/zadanie-domowe-11/05b-logowanie-jasny.png), [05c-logowanie-ciemny.png](https://github.com/KubAI8/laba_project/blob/main/docs/zadanie-domowe-11/05c-logowanie-ciemny.png), [01a-landing-gora-ciemny.png](https://github.com/KubAI8/laba_project/blob/main/docs/zadanie-domowe-11/01a-landing-gora-ciemny.png) |

Dane z panelu na zrzutach: 2 aktywnych użytkowników, 7 kont, 53 nowe rozmowy w 30 dniach (22 w 7 dniach), 254 102 tokenów (249 353 wejściowych i 4 749 wyjściowych), koszt szacunkowy ≈ $0,5462 (ceny modeli pobierane z OpenRouter).

Zrzuty strony użytkowników i bezpieczeństwa celowo nie są w repozytorium, bo pokazują adresy e-mail kont. Obie strony otworzyły się i wyświetliły dane (tabela: 7 wierszy, „Kont: 7 z 7”).

### Podgląd domeny i HTTPS (test 3)

```
agentnova.pl         A      216.198.79.1
www.agentnova.pl     CNAME  c4c2b4f0ce4350f1.vercel-dns-017.com.
certyfikat           CN=agentnova.pl, Let's Encrypt, ważny 14.12.2026 – 14.03.2027
nagłówek             strict-transport-security: max-age=63072000
http://agentnova.pl/        -> 308 https://agentnova.pl/
https://www.agentnova.pl/   -> 308 https://agentnova.pl/
```

### Test 4 — tagi w `<head>` strony `/login`

```
og:image          https://agentnova.pl/opengraph-image?…   (1200 × 630, PNG)
twitter:card      summary_large_image
icon              /icon/karta (32), /icon/192, /icon/512
apple-touch-icon  /apple-icon (180)
manifest          /manifest.webmanifest  (standalone, ikony 192 i 512, kolory #04050c)
theme-color       #e6dff6 (jasny tryb systemu) i #04050c (ciemny)
```

### Lighthouse na `https://agentnova.pl/` (15.12.2026, Mobile, 5 kategorii)

| Kategoria | Wynik |
|---|---|
| Performance | 98 (pierwszy raport: 93) |
| Accessibility | 100 |
| Best Practices | 100 |
| SEO | 100 (pierwszy raport: 91) |
| Agentic browsing | 98 (pierwszy raport: 50) |

Metryki: FCP 1,0 s, LCP 2,3 s, TBT 80 ms, CLS 0, Speed Index 1,7 s.

- Dodałem `robots.txt`, `sitemap.xml`, `llms.txt` i `/.well-known/ard.json` (SEO 91 → 100, Agentic 50 → 98).
- Czat (biblioteki `ai` i `zod`, ok. 350 KB) ładuje się dopiero po zalogowaniu, a biblioteka Supabase dopiero przy użyciu, więc strona powitalna jest lżejsza (Performance 93 → 98).
- Zostało `ard-schema` (ważność Low): „text/html nie jest standardowym typem odkrywania”. Żaden standardowy typ nie pasuje do zwykłej strony WWW, a fałszywej karty agenta nie dodawałem.
- LCP 2,3 s wynika z animacji wejścia nagłówka hero; wygląd zostawiłem bez zmian.

## Co wyszło i co poprawiłem

- **Przegląd na różnych szerokościach (320–1280 px).** Przy 768 px pasek menu z przyciskiem „Panel” i nazwą konta wychodził poza ekran (857 px zamiast 768 px). Poprawione: przyciski zawijają się do drugiego wiersza.
- **Aktywna zakładka-link** w menu panelu i przy przełączniku 7 / 30 dni nic nie pokazywała. Teraz jest podświetlona jak zakładka w czacie.
- **Kontrast w jasnym motywie.** Etykieta „Do weryfikacji” miała pomarańczowy tekst o kontraście 2,0:1; po poprawce ciemny bursztyn, 4,6:1 na tle strony. Ikony na stronie powitalnej poprawione tak samo.
- **Tytuł „AGENT” na logowaniu** miał w jasnym motywie pomarańczowy odcinek gradientu (ok. 2:1). Teraz gradient jest niebiesko-różowo-fioletowy, wszystkie kolory ≥ 3:1 (test 5 wykrył to na zrzucie).
- **Daty briefingów** skrócone do „14.12.2026, 09:57”, podpowiedź o przewijaniu tabeli użytkowników na wąskich ekranach, odstępy w profilu.
- **Domena.** Po dodaniu domeny w Vercel DNS w home.pl nie miał rekordów („Invalid Configuration”). Dodałem rekord A i CNAME, potem zmieniłem na wartości zalecane przez Vercel. Główny adres to `https://agentnova.pl`, `www` przekierowuje na niego.
- **Podgląd linku** pokazuje hasło ze strony powitalnej i adres `agentnova.pl` w rogu (adres bierze się ze zmiennej `NEXT_PUBLIC_SITE_URL`).

## Znane ograniczenia

- Aplikacja **nie ma service workera**, więc nie działa offline. Manifest jest kompletny (nazwa, `start_url`, tryb `standalone`, ikony 192 i 512), ale instalacji jako aplikacji nie klikałem w przeglądarce.
- Kolor paska przeglądarki (`theme-color`) zależy od trybu systemu, a nie od przełącznika motywu w aplikacji.
- Podglądu linku w Messengerze i Slacku nie sprawdzałem. Obraz i tagi są poprawne, ale te serwisy trzymają stary podgląd w pamięci podręcznej (do odświeżenia: Facebook Sharing Debugger).
- Wykresy pokazują dane z `api_usage` i `conversations`; ceny modeli są szacunkiem z cen publikowanych przez OpenRouter, więc koszt to ≈, a nie kwota z faktury.

## Testy automatyczne

**767 testów przechodzi, 0 błędów** (93 pliki w `tests/`, uruchamiane `node --test`). Najważniejsze dla tego zadania:

- `tests/landing.test.ts`, `tests/login-landing.test.ts` — strona powitalna i przycisk CTA,
- `tests/reel.test.ts` — rolka i jej przycisk,
- `tests/admin-panel.test.ts` — dashboard, tabela użytkowników, blokada kont, ochrona stron `/admin`,
- `tests/brand.test.ts` — ikony, obraz podglądu, manifest, `theme-color`, kontrast WCAG w obu motywach (etykieta „Do weryfikacji”, tytuł), brak pomarańczu jako koloru tekstu,
- `tests/theme-contrast.test.ts`, `tests/motion.test.ts` — motywy i przełącznik ruchu,
- `tests/discovery.test.ts` — `robots.txt`, `sitemap.xml`, `llms.txt`, `ard.json`.

## Krótki opis zmian (do oddania)

- Strona powitalna dla gości (`/`) z hasłem, przykładem rozmowy, sekcjami i przyciskiem „Zacznij za darmo” do rejestracji; rolka `/rolka`.
- Panel administratora: wykresy Recharts (użytkownicy, rozmowy, tokeny wejściowe i wyjściowe, koszty), przełącznik 7 / 30 dni, tabela użytkowników z blokadą kont, strona bezpieczeństwa; dostęp tylko dla administratorów, sprawdzany na serwerze.
- Własna domena `agentnova.pl` z HTTPS i przekierowaniem `www`; logowanie przez Google i e-mail działa na nowym adresie.
- Ikona, favicony, `apple-touch-icon`, obraz podglądu linku z hasłem ze strony powitalnej, manifest PWA, jasny i ciemny `theme-color`.
- Motywy jasny i ciemny: poprawiony kontrast etykiety „Do weryfikacji”, ikon i tytułu; menu zawija się na tablecie; ekrany błędu, ładowania i „Nie ma takiej strony”.
