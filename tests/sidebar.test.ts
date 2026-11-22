// Pasek boczny czatu: czysty mapper listy rozmów i endpoint, który najpierw sprawdza sesję.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { ConversationSummary } from "../lib/conversations.ts";
import { SIDEBAR_LIMIT, formatSidebarDate, toSidebarItems } from "../lib/sidebar.ts";

const summary = (n: number, extra: Partial<ConversationSummary> = {}): ConversationSummary => ({
  id: `id-${n}`,
  title: `Rozmowa ${n}`,
  createdAt: "2026-11-22T10:00:00Z",
  lastMessageAt: "2026-11-22T13:05:00Z",
  messageCount: 4,
  running: false,
  ...extra,
});

test("pasek boczny: tytuł, data w czasie Warszawy i liczba wiadomości; agent pracujący w tle ma znacznik zamiast daty", () => {
  const [item, working] = toSidebarItems([summary(1), summary(2, { running: true })]);
  assert.equal(item.id, "id-1");
  assert.equal(item.title, "Rozmowa 1");
  assert.equal(item.running, false);
  assert.match(item.meta, /^22 lis,? 14:05 · 4 wiadomości$/, "13:05 UTC to 14:05 w Warszawie");
  assert.deepEqual([working.meta, working.running], ["⏳ agent pracuje…", true]);
  assert.match(formatSidebarDate("2026-07-01T10:00:00Z"), /12:00/, "czas letni");
});

test("pasek boczny: rozmowa bez wiadomości ma tylko datę, a lista jest ucięta do limitu", () => {
  assert.match(toSidebarItems([summary(1, { messageCount: 0 })])[0].meta, /^22 lis,? 14:05$/);
  const many = Array.from({ length: SIDEBAR_LIMIT + 10 }, (_, i) => summary(i));
  assert.equal(toSidebarItems(many).length, SIDEBAR_LIMIT);
  assert.equal(toSidebarItems(many, 5).length, 5);
  assert.deepEqual(toSidebarItems([]), []);
});

test("endpoint listy rozmów: sesja przed bazą, brak bazy to 503, błąd odczytu to 502 bez szczegółów, odpowiedź bez cache", () => {
  const route = readFileSync(new URL("../app/api/conversations/route.ts", import.meta.url), "utf8");
  const session = route.indexOf("await requireSession()");
  assert.ok(session > 0 && session < route.indexOf("getSupabase()"), "sesja sprawdzana przed dotknięciem bazy");
  assert.match(route, /status: 503/);
  assert.match(route, /status: 502/);
  assert.match(route, /"Cache-Control": "no-store"/);
  assert.match(route, /toSidebarItems\(await listConversations\(db\)\)/);
});
