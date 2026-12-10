<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Dane użytkownika: tylko w bazie, jako zalogowana osoba

- Notatki agenta (tabela `notes`, `lib/notes.ts`), tak jak rozmowy i profil, zapisujemy i czytamy wyłącznie klientem zalogowanej osoby (`getUserDb`). Nigdy kluczem secret i nigdy w pamięci serwera (jest wspólna dla wszystkich kont).
- O tym, czyje to dane, decyduje sesja sprawdzona na serwerze: `user_id` wpisuje baza, a RLS oddaje tylko własne wiersze. Model ani przeglądarka go nie podają.

## Dostęp: cztery świadome wyjątki

- Tabela `briefings` jest wspólna i korzysta z klucza secret (`lib/supabase.ts`), tak jak baza wiedzy. Zapis i odczyt tylko po stronie serwera (strona `/briefings` czyta ją dopiero po sprawdzeniu zalogowanej osoby). Rozmów, wiadomości i profili nadal nie czytamy tym kluczem.
- Tabela `api_usage` (licznik limitu, `lib/rate-limit.ts`) ma RLS bez polityk: czytamy ją i zapisujemy tylko kluczem secret, po sprawdzeniu logowania. To jedyne miejsce, w którym kod sam podaje `user_id` (ze zweryfikowanej sesji). Każdy nowy endpoint wywołujący model albo płatną usługę zaczyna od `requireSession()`, a zaraz potem `checkRateLimit()`.
- Tabela `security_events` (dziennik blokad, `lib/security-events.ts`) też ma RLS bez polityk: zapis i odczyt tylko kluczem secret. Zapisujemy kto, rodzaj i krótki powód — nigdy treści rozmów, odrzuconych wiadomości ani dokumentów. Każda nowa blokada dopisuje zdarzenie; przekroczenia limitów najwyżej raz na 10 minut na osobę i rodzaj limitu.
- Endpointy dla automatu (cron, webhook) zamiast zalogowanej osoby najpierw sprawdzają sekret z nagłówka `Authorization` (`lib/auth/automation.ts`). Odmowa to 401, przed bazą i modelem. Sekretu nie umieszczamy w adresie.

## Limity i panel bezpieczeństwa

- Dwa osobne limity w jednej funkcji (`consumeQuota`): wywołania na godzinę (`RATE_LIMIT_PER_HOUR`, domyślnie 50) i tokeny na dzień od polskiej północy (`DAILY_TOKEN_LIMIT`, domyślnie 10000).
- Każde nowe wywołanie modelu dla użytkownika dostaje nakładkę `usage.language / embedding / image` (`lib/usage.ts`), inaczej jego tokeny nie liczą się do limitu. Liczby bierzemy tylko od AI SDK, nie szacujemy.
- Strona `/admin/security` sprawdza `ADMIN_EMAILS` na serwerze, zanim cokolwiek odczyta.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
