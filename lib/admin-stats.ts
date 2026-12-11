// Liczenie danych panelu administratora z surowych wierszy. Czyste funkcje bez bazy i bez czasu „teraz” (podajemy go z zewnątrz).
// Dni liczymy w czasie polskim (jak limit dzienny w lib/warsaw-time.ts), a dzień bez danych to zero, nie przerwa.
import { MODEL_PRICES, type ModelPrice } from "./model-prices.ts";
import { priceFor } from "./openrouter-prices.ts";
import { warsawMidnight } from "./warsaw-time.ts";

export const DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit" });
const labelFormat = new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", weekday: "short", day: "2-digit", month: "2-digit" });

// Dzień kalendarzowy w Polsce jako RRRR-MM-DD.
export const dayOf = (time: number | string) => dayFormat.format(typeof time === "string" ? Date.parse(time) : time);

export type Day = { key: string; label: string; start: number };

// Ostatnie `count` dni z dzisiejszym na końcu. +12 godzin trafia w środek dnia, więc zmiana czasu nie przesuwa granicy.
export function lastDays(now: number, count: number = DAYS): Day[] {
  const today = warsawMidnight(now);
  return Array.from({ length: count }, (_, index) => {
    const start = warsawMidnight(today - (count - 1 - index) * DAY_MS + 12 * 60 * 60 * 1000);
    return { key: dayOf(start + 12 * 60 * 60 * 1000), label: labelFormat.format(start + 12 * 60 * 60 * 1000), start };
  });
}

// Początek okna 7 dni (polska północ pierwszego dnia) jako ISO — do zapytań do bazy.
export const windowStart = (now: number, count: number = DAYS) => new Date(lastDays(now, count)[0].start).toISOString();

export type UsageRow = { user_id: string; created_at: string; model: string | null; input_tokens: number; output_tokens: number };

const tokensOf = (row: Pick<UsageRow, "input_tokens" | "output_tokens">) => (row.input_tokens ?? 0) + (row.output_tokens ?? 0);

// Koszt w USD albo null, gdy któryś model z tokenami nie ma ceny w lib/model-prices.ts. Brak zużycia to 0 (naprawdę nic nie kosztowało).
export function estimateCost(
  rows: Pick<UsageRow, "model" | "input_tokens" | "output_tokens">[],
  prices: Record<string, ModelPrice> = MODEL_PRICES,
): { usd: number | null; missing: string[] } {
  let usd = 0;
  const missing = new Set<string>();
  for (const row of rows) {
    if (tokensOf(row) === 0) continue;
    const price = priceFor(row.model, prices);
    if (!price) {
      missing.add(row.model ?? "(brak nazwy modelu)");
      continue;
    }
    usd += ((row.input_tokens ?? 0) * price.inputPerMillion + (row.output_tokens ?? 0) * price.outputPerMillion) / 1_000_000;
  }
  return { usd: missing.size ? null : usd, missing: [...missing].sort() };
}

export type DashboardInput = {
  now: number;
  /** Daty założenia kont z Supabase Auth; null = nie udało się odczytać. */
  accountDates: string[] | null;
  /** Wiersze api_usage z ostatnich 7 dni. */
  usage: UsageRow[];
  /** Rozmowy z 7 dni (dzień RRRR-MM-DD i liczba); null = brak danych (funkcja SQL jeszcze nie istnieje albo błąd). */
  conversations: { day: string; n: number }[] | null;
  prices?: Record<string, ModelPrice>;
};

export type Dashboard = {
  days: Day[];
  tiles: {
    activeUsers: number;
    totalAccounts: number | null;
    newAccounts: number | null;
    conversations: number | null;
    tokens: number;
    costUsd: number | null;
    costMissing: string[];
  };
  series: {
    newAccounts: number[] | null;
    activeUsers: number[];
    conversations: number[] | null;
    tokens: number[];
    costUsd: (number | null)[];
  };
};

export function buildDashboard({ now, accountDates, usage, conversations, prices = MODEL_PRICES }: DashboardInput): Dashboard {
  const days = lastDays(now);
  const index = new Map(days.map((day, i) => [day.key, i]));
  const zeros = () => days.map(() => 0);

  const active = days.map(() => new Set<string>());
  const tokens = zeros();
  const rowsByDay: UsageRow[][] = days.map(() => []);
  for (const row of usage) {
    const i = index.get(dayOf(row.created_at));
    if (i === undefined) continue; // wiersz spoza okna (np. z przesunięcia strefy) nie wpada do żadnego dnia
    active[i].add(row.user_id);
    tokens[i] += tokensOf(row);
    rowsByDay[i].push(row);
  }
  const windowUsers = new Set(usage.filter((row) => index.has(dayOf(row.created_at))).map((row) => row.user_id));

  const newAccounts = accountDates ? zeros() : null;
  if (accountDates && newAccounts) {
    for (const date of accountDates) {
      const i = index.get(dayOf(date));
      if (i !== undefined) newAccounts[i] += 1;
    }
  }
  const convs = conversations ? zeros() : null;
  if (conversations && convs) {
    for (const row of conversations) {
      const i = index.get(row.day);
      if (i !== undefined) convs[i] += row.n;
    }
  }

  const perDayCost = rowsByDay.map((rows) => estimateCost(rows, prices));
  const total = estimateCost(rowsByDay.flat(), prices);
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

  return {
    days,
    tiles: {
      activeUsers: windowUsers.size,
      totalAccounts: accountDates ? accountDates.length : null,
      newAccounts: newAccounts ? sum(newAccounts) : null,
      conversations: convs ? sum(convs) : null,
      tokens: sum(tokens),
      costUsd: total.usd,
      costMissing: total.missing,
    },
    series: {
      newAccounts,
      activeUsers: active.map((set) => set.size),
      conversations: convs,
      tokens,
      costUsd: perDayCost.map((cost) => cost.usd),
    },
  };
}

// ——— Użytkownicy ———
export type AuthAccount = { id: string; email: string | null; created_at: string; last_sign_in_at: string | null; banned_until: string | null };
export type UserRow = {
  id: string;
  email: string;
  createdAt: string;
  lastSignIn: string | null;
  conversations: number | null;
  tokens7: number;
  tokensToday: number;
  blockedAttempts: number;
  blocked: boolean;
  /** Admin (adres z ADMIN_EMAILS) albo ta sama osoba, która patrzy: nie wolno jej zablokować. */
  protectedAccount: boolean;
};

export const isBlockedNow = (bannedUntil: string | null | undefined, now: number) => !!bannedUntil && Date.parse(bannedUntil) > now;

export function buildUserRows(input: {
  now: number;
  accounts: AuthAccount[];
  usage: Pick<UsageRow, "user_id" | "created_at" | "input_tokens" | "output_tokens">[];
  conversationTotals: Map<string, number> | null;
  blockedAttempts: Map<string, number>;
  isProtected: (account: AuthAccount) => boolean;
}): UserRow[] {
  const today = dayOf(input.now);
  const tokens7 = new Map<string, number>();
  const tokensToday = new Map<string, number>();
  for (const row of input.usage) {
    const used = tokensOf(row);
    tokens7.set(row.user_id, (tokens7.get(row.user_id) ?? 0) + used);
    if (dayOf(row.created_at) === today) tokensToday.set(row.user_id, (tokensToday.get(row.user_id) ?? 0) + used);
  }
  return input.accounts.map((account) => ({
    id: account.id,
    email: account.email ?? "(brak adresu)",
    createdAt: account.created_at,
    lastSignIn: account.last_sign_in_at,
    conversations: input.conversationTotals ? (input.conversationTotals.get(account.id) ?? 0) : null,
    tokens7: tokens7.get(account.id) ?? 0,
    tokensToday: tokensToday.get(account.id) ?? 0,
    blockedAttempts: input.blockedAttempts.get(account.id) ?? 0,
    blocked: isBlockedNow(account.banned_until, input.now),
    protectedAccount: input.isProtected(account),
  }));
}
