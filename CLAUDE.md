# Zasady pracy w tym projekcie

## Testy ręczne i prompty do czatu

- Każdą wiadomość, którą użytkownik ma wkleić w czacie aplikacji (prompt testowy), podawaj w osobnym bloku kodu — jedna wiadomość, jeden blok. Nie łącz kilku w jednym bloku i nie wplataj ich w zdanie ani w listę.
- Scenariusze testów sprawdzających zapisuj jako osobne, ponumerowane punkty: co zrobić, prompt w bloku kodu, a pod blokiem, co użytkownik ma zobaczyć.
- Na końcu testów napisz, czego oczekujesz od użytkownika (co ma sprawdzić i co odpisać).

## Podsumowanie lekcji i oddanie zadania domowego

Kolejność, której trzymamy się przy każdej lekcji (Zadanie N):

1. **Treść zadania.** Użytkownik wkleja zrzuty zadania i pracy domowej (kryteria, punkty, termin). Z nich wynika, co ma pokazać oddanie.
2. **Zadania testowe dla użytkownika.** Dajesz ponumerowaną listę testów do przejścia w przeglądarce, po jednym na kryterium oceny
   (zgodnie z zasadami wyżej: każdy prompt w osobnym bloku kodu, pod nim, co ma być widać i co odesłać: odpowiedź albo zrzut).
   Zaznacz, które zrzuty są obowiązkowe do oddania (np. wiersz w tabeli Supabase i odpowiedź agenta).
3. **Wyniki.** Użytkownik odsyła odpowiedzi i zrzuty. Jeśli coś nie działa, najpierw poprawiasz kod (testy, build, commit na gałęzi), potem powtarzasz test.
4. **Dokument do oddania** `docs/zadanie-domowe-N.md`, w układzie jak `docs/zadanie-domowe-4.md`: Linki (repozytorium, commit, ten dokument, Vercel) →
   tabela „kryteria i gdzie je widać” → praca domowa (scenariusz i dwa zdania opisu na czat kursu) → **wyniki testów w przeglądarce**
   (tabela z odpowiedzi i zrzutów użytkownika, ze skrótem polecenia i wynikiem ✅/❌) → co wyszło i co poprawiono → testy automatyczne
   (liczba i pliki) → krótki opis zmian.
5. **Kopia na pulpicie:** `~/Desktop/zadanie-domowe-N.md` (tymczasowa, do usunięcia po sprawdzeniu zadania, na sygnał użytkownika).
6. **Wdrożenie:** commit dokumentu, push na `main` w `KubAI8/laba_project` (Vercel), usunięcie gałęzi roboczej (zdalnej i lokalnej)
   oraz worktree. Przed pushem sprawdź, że zmienne środowiskowe nowych funkcji są ustawione w Vercel (nazwy, bez wartości).
   Jeśli sesja nie może pushować na `main` (np. sesja w tle), podaj użytkownikowi gotowe komendy do wklejenia z `!`.
7. **Link do dokumentu i commita** podaj na końcu, razem z krótkim opisem do wklejenia na czat kursu.
