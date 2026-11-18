// Praca agenta w tle: znacznik „pracuje”, Stop przez bazę, zawieszone prace i widok rozmowy w trakcie odpowiedzi.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { UIMessage } from "ai";
import { RUN_STALE_MS, finishRun, getRunState, requestStop, startRun, watchRun } from "../lib/conversation-runs.ts";
import { listConversations, loadConversationView, saveExchange } from "../lib/conversations.ts";
import { createFakeDb } from "./fake-db.ts";

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const B = "bbbbbbbb-0000-4000-8000-000000000002";

const message = (role: "user" | "assistant", text: string): UIMessage => ({
  id: `${role}-${text}`,
  role,
  parts: [{ type: "text", text }],
});
const begin = (db: Parameters<typeof startRun>[0], id: string, question: string) =>
  startRun(db, { conversationId: id, title: question, pendingText: question });
const waitFor = async (condition: () => boolean, ms = 1000) => {
  const deadline = Date.now() + ms;
  while (!condition() && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 5));
  return condition();
};

test("praca: pierwsze pytanie startuje, drugie w tej samej rozmowie czeka", async () => {
  const { db } = createFakeDb();
  assert.equal(await begin(db, A, "Pierwsze"), "started");
  assert.equal(await begin(db, A, "Drugie"), "busy"); // dwie odpowiedzi naraz pomieszałyby kolejność
  await finishRun(db, A);
  assert.equal(await begin(db, A, "Drugie"), "started");
});

test("praca: zawieszona (starsza niż limit) nie blokuje rozmowy", async () => {
  const { db, tables } = createFakeDb();
  await begin(db, A, "Pierwsze");
  tables.conversations[0].running_since = new Date(Date.now() - RUN_STALE_MS - 1000).toISOString();
  assert.deepEqual(await getRunState(db, A), { running: false, pendingText: null });
  assert.equal(await begin(db, A, "Drugie"), "started");
});

test("praca: dwie rozmowy działają niezależnie", async () => {
  const { db } = createFakeDb();
  assert.equal(await begin(db, A, "Pytanie A"), "started");
  assert.equal(await begin(db, B, "Pytanie B"), "started");
  await finishRun(db, A);
  assert.equal((await getRunState(db, A)).running, false);
  assert.deepEqual(await getRunState(db, B), { running: true, pendingText: "Pytanie B" });
});

test("w trakcie odpowiedzi widok rozmowy ma pytanie w toku, a po zapisie gotowe wiadomości", async () => {
  const { db } = createFakeDb();
  await saveExchange(db, { conversationId: A, user: message("user", "Stare"), assistant: message("assistant", "Stara odpowiedź") });
  await begin(db, A, "Nowe pytanie");

  // Przeglądarka wraca do rozmowy w trakcie pracy agenta.
  const during = await loadConversationView(db, A);
  assert.equal(during.running, true);
  assert.equal(during.pendingText, "Nowe pytanie");
  assert.equal(during.messages.length, 2); // pytanie w toku nie jest jeszcze w bazie jako wiadomość

  // Serwer kończy sam, bez przeglądarki: zapis pary i zamknięcie pracy.
  await saveExchange(db, { conversationId: A, user: message("user", "Nowe pytanie"), assistant: message("assistant", "Nowa odpowiedź") });
  await finishRun(db, A);
  const after = await loadConversationView(db, A);
  assert.equal(after.running, false);
  assert.equal(after.pendingText, null);
  assert.deepEqual(
    after.messages.map((m) => (m.parts[0] as { text: string }).text),
    ["Stare", "Stara odpowiedź", "Nowe pytanie", "Nowa odpowiedź"],
  );
});

test("historia: rozmowa z pierwszym pytaniem w toku jest widoczna jako „pracuje”, zawieszona nie", async () => {
  const { db, tables } = createFakeDb();
  await begin(db, A, "Zadanie na długo");

  let list = await listConversations(db);
  assert.deepEqual(list.map((c) => [c.id, c.title, c.messageCount, c.running]), [[A, "Zadanie na długo", 0, true]]);

  await saveExchange(db, { conversationId: A, user: message("user", "Zadanie na długo"), assistant: message("assistant", "Gotowe") });
  await finishRun(db, A);
  list = await listConversations(db);
  assert.deepEqual(list.map((c) => [c.messageCount, c.running]), [[2, false]]);

  // Pusta rozmowa po padzie serwera (praca martwa, brak wiadomości) nie śmieci na liście.
  await begin(db, B, "Martwe");
  tables.conversations.find((c) => c.id === B)!.running_since = new Date(Date.now() - RUN_STALE_MS - 1000).toISOString();
  assert.deepEqual((await listConversations(db)).map((c) => c.id), [A]);
});

test("Stop: działa tylko na trwającą pracę i zatrzymuje odpowiedź przez bazę", async () => {
  const { db, tables } = createFakeDb();
  assert.equal(await requestStop(db, A), false); // nic nie trwa

  await begin(db, A, "Długie zadanie");
  const run = watchRun(db, A, 5000, 10);
  assert.equal(run.signal.aborted, false);

  assert.equal(await requestStop(db, A), true);
  assert.equal(tables.conversations[0].stop_requested, true);
  assert.equal(await waitFor(() => run.signal.aborted), true, "odpowiedź dostaje sygnał zatrzymania");

  await run.end();
  await run.done;
  assert.deepEqual(await getRunState(db, A), { running: false, pendingText: null });
  assert.equal(tables.conversations[0].stop_requested, false);
});

test("Stop jednej rozmowy nie zatrzymuje drugiej", async () => {
  const { db } = createFakeDb();
  await begin(db, A, "A");
  await begin(db, B, "B");
  const runA = watchRun(db, A, 5000, 10);
  const runB = watchRun(db, B, 5000, 10);

  await requestStop(db, A);
  assert.equal(await waitFor(() => runA.signal.aborted), true);
  await new Promise((resolve) => setTimeout(resolve, 60)); // B miała kilka okazji, żeby się zatrzymać
  assert.equal(runB.signal.aborted, false);
  assert.equal((await getRunState(db, B)).running, true);

  await Promise.all([runA.end(), runB.end()]);
});

test("zegar zamyka pracę sam, a end() można wołać wielokrotnie", async () => {
  const { db } = createFakeDb();
  await begin(db, A, "Zadanie");
  const run = watchRun(db, A, 30, 10);
  await run.done; // zegar zadziałał, strumień nigdy nie dotarł do końca
  assert.equal((await getRunState(db, A)).running, false);
  await run.end();
  await run.end();
});
