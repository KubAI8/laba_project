// Limit prób logowania z rosnącą blokadą: po MAX_ATTEMPTS błędnych hasłach z jednego adresu blokada trwa 1 minutę, po kolejnej serii
// błędów 3, potem 5, 10 i 15 minut (dłużej nie). Literówka kosztuje chwilę, a zgadywanie hasła szybko robi się nieopłacalne.
// Po FORGET_AFTER_MS spokoju kary są zapominane. Czyste funkcje — liczniki trzyma trasa logowania (w pamięci jednego procesu, więc
// to nie jest globalna ochrona na hostingu z wieloma instancjami). Trasa liczy próby dwukrotnie: po adresie IP (z nagłówka platformy,
// nie od klienta) i po e-mailu konta, więc zmiana adresu nie pomaga w zgadywaniu hasła do jednego konta.

export const MAX_ATTEMPTS = 5;
// Długości kolejnych blokad w sekundach; po wyczerpaniu listy obowiązuje ostatnia.
export const LOCK_STEPS_S = [60, 180, 300, 600, 900];
export const FORGET_AFTER_MS = 30 * 60 * 1000;

export type Entry = {
  failures: number; // błędne hasła w bieżącej serii (przed następną blokadą)
  level: number; // ile blokad już było (wybiera długość następnej)
  lockedUntil: number; // ms; 0 = brak blokady
  lastAt: number; // ms ostatniego błędu albo utworzenia wpisu
};

export const newEntry = (now: number): Entry => ({ failures: 0, level: 0, lockedUntil: 0, lastAt: now });

// Stan na początku żądania: brak wpisu albo długa cisza po ostatniej blokadzie = czysta karta.
export function refresh(entry: Entry | undefined, now: number): Entry {
  if (!entry) return newEntry(now);
  return entry.lockedUntil <= now && now - entry.lastAt > FORGET_AFTER_MS ? newEntry(now) : entry;
}

// Ile sekund jeszcze trwa blokada (zaokrąglone w górę; 0 = można próbować).
export function lockedFor(entry: Entry, now: number): number {
  return Math.max(0, Math.ceil((entry.lockedUntil - now) / 1000));
}

// Błędne hasło: nowy stan i długość uruchomionej blokady w sekundach (0 = jeszcze nie ma blokady). Piąty błąd z rzędu blokuje
// od razu, więc ekran logowania pokazuje odliczanie już po nim, a nie dopiero po szóstej próbie.
export function registerFailure(entry: Entry, now: number): { entry: Entry; lockSeconds: number } {
  const failures = entry.failures + 1;
  if (failures < MAX_ATTEMPTS) return { entry: { ...entry, failures, lastAt: now }, lockSeconds: 0 };
  const lockSeconds = LOCK_STEPS_S[Math.min(entry.level, LOCK_STEPS_S.length - 1)];
  return { entry: { failures: 0, level: entry.level + 1, lockedUntil: now + lockSeconds * 1000, lastAt: now }, lockSeconds };
}

// Ile liczników (adresów IP i e-maili) trzymamy naraz. Klucze pochodzą od klienta, więc bez limitu dałoby się zapchać pamięć serwera
// zmyślonymi adresami.
export const MAX_TRACKED = 10_000;

// Przycina mapę liczników do max wpisów: najpierw wyrzuca wpisy zapomniane (bez blokady i po długiej ciszy), a gdyby to nie
// wystarczyło, najstarsze. Wywoływane po dopisaniu wpisu.
export function prune(map: Map<string, Entry>, now: number, max = MAX_TRACKED): void {
  if (map.size <= max) return;
  for (const [key, entry] of map) {
    if (entry.lockedUntil <= now && now - entry.lastAt > FORGET_AFTER_MS) map.delete(key);
  }
  for (const key of map.keys()) {
    if (map.size <= max) break;
    map.delete(key);
  }
}

// Najdłuższa z kilku blokad (sekundy; 0 = żadna): liczy się ta, która kończy się najpóźniej.
export const longestLock = (...seconds: number[]): number => Math.max(0, ...seconds);
