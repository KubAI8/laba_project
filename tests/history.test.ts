// Historia rozmów: kolejność po odświeżeniu, brak duplikatów i brak mieszania rozmów — na atrapie bazy.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createFakeDb } from "./fake-db.ts";
import type { UIMessage } from "ai";
import {
  formatMessageCount,
  listConversations,
  loadConversation,
  loadLastConversation,
  saveExchange,
} from "../lib/conversations.ts";

const message = (role: "user" | "assistant", text: string): UIMessage => ({
  id: `${role}-${text}`,
  role,
  parts: [{ type: "text", text }],
});
const say = (db: SupabaseClient, conversationId: string, question: string, answer: string) =>
  saveExchange(db, { conversationId, user: message("user", question), assistant: message("assistant", answer) });
const texts = (messages: UIMessage[]) =>
  messages.map((m) => (m.parts[0] as { text: string }).text);

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const B = "bbbbbbbb-0000-4000-8000-000000000002";

test("F5: wiadomości wracają w kolejności rozmowy", async () => {
  const { db } = createFakeDb();
  await say(db, A, "pytanie 1", "odpowiedź 1");
  await say(db, A, "pytanie 2", "odpowiedź 2");
  await say(db, A, "pytanie 3", "odpowiedź 3");
  const messages = await loadConversation(db, A);
  assert.deepEqual(texts(messages), [
    "pytanie 1", "odpowiedź 1", "pytanie 2", "odpowiedź 2", "pytanie 3", "odpowiedź 3",
  ]);
  assert.deepEqual(messages.map((m) => m.role), ["user", "assistant", "user", "assistant", "user", "assistant"]);
});

test("dwie rozmowy się nie mieszają, a kolejna wiadomość dopisuje się do właściwej", async () => {
  const { db, tables } = createFakeDb();
  await say(db, A, "A: pytanie 1", "A: odpowiedź 1");
  await say(db, B, "B: pytanie 1", "B: odpowiedź 1");
  await say(db, A, "A: pytanie 2", "A: odpowiedź 2"); // wracamy do A po rozmowie B

  assert.deepEqual(texts(await loadConversation(db, A)), [
    "A: pytanie 1", "A: odpowiedź 1", "A: pytanie 2", "A: odpowiedź 2",
  ]);
  assert.deepEqual(texts(await loadConversation(db, B)), ["B: pytanie 1", "B: odpowiedź 1"]);
  // Numeracja jest osobna w każdej rozmowie.
  const positions = (id: string) => tables.messages.filter((m) => m.conversation_id === id).map((m) => m.position);
  assert.deepEqual(positions(A), [1, 2, 3, 4]);
  assert.deepEqual(positions(B), [1, 2]);
});

test("zapisy naraz do jednej rozmowy: nic się nie gubi i nie dubluje", async () => {
  const { db, tables } = createFakeDb();
  await say(db, A, "start", "ok");
  await Promise.all([say(db, A, "pytanie X", "odpowiedź X"), say(db, A, "pytanie Y", "odpowiedź Y")]);

  const all = texts(await loadConversation(db, A));
  assert.equal(all.length, 6);
  for (const expected of ["pytanie X", "odpowiedź X", "pytanie Y", "odpowiedź Y"]) {
    assert.equal(all.filter((text) => text === expected).length, 1, `${expected} dokładnie raz`);
  }
  // Pytanie i jego odpowiedź zawsze obok siebie.
  assert.equal(all[all.indexOf("pytanie X") + 1], "odpowiedź X");
  assert.equal(all[all.indexOf("pytanie Y") + 1], "odpowiedź Y");
  const positions = tables.messages.map((m) => m.position as number).sort((a, b) => a - b);
  assert.deepEqual(positions, [1, 2, 3, 4, 5, 6]);
});

test("pusta odpowiedź nie zostawia w bazie samego pytania", async () => {
  const { db, tables } = createFakeDb();
  await saveExchange(db, { conversationId: A, user: message("user", "pytanie"), assistant: { id: "x", role: "assistant", parts: [] } });
  assert.equal(tables.messages.length, 0);
  assert.equal(tables.conversations.length, 0);
});

test("lista: rozmowa z najświeższą wiadomością na górze, tytuł z pierwszego pytania, liczba wiadomości", async () => {
  const { db, tables } = createFakeDb();
  await say(db, A, "Ile kosztuje konsultacja?", "150 zł");
  await say(db, B, "Jaka będzie pogoda?", "Słonecznie");
  await say(db, A, "A rabat?", "Nie wiem"); // A powstała pierwsza, ale ma najnowszą wiadomość
  tables.conversations.push({ id: "cccccccc-0000-4000-8000-000000000003", title: "Pusta", created_at: "2026-11-19T00:00:00.000Z" });

  const list = await listConversations(db);
  assert.deepEqual(list.map((c) => [c.id, c.title, c.messageCount]), [
    [A, "Ile kosztuje konsultacja?", 4],
    [B, "Jaka będzie pogoda?", 2],
  ]); // rozmowa bez wiadomości się nie pokazuje
  assert.ok(Date.parse(list[0].lastMessageAt) > Date.parse(list[1].lastMessageAt));

  await say(db, B, "Jutro też?", "Tak"); // B odpisała później, więc wraca na górę
  assert.deepEqual((await listConversations(db)).map((c) => c.id), [B, A]);
});

test("ostatnia rozmowa to ta z najnowszą wiadomością", async () => {
  const { db } = createFakeDb();
  await say(db, A, "a1", "a1!");
  await say(db, B, "b1", "b1!");
  assert.equal((await loadLastConversation(db))?.id, B);
  await say(db, A, "a2", "a2!");
  const last = await loadLastConversation(db);
  assert.equal(last?.id, A);
  assert.deepEqual(texts(last?.messages ?? []), ["a1", "a1!", "a2", "a2!"]);
});

test("nieznany identyfikator to pusta rozmowa, a pusta baza to brak ostatniej", async () => {
  const { db } = createFakeDb();
  assert.deepEqual(await loadConversation(db, A), []);
  assert.equal(await loadLastConversation(db), null);
});

test("liczba wiadomości po polsku", () => {
  assert.equal(formatMessageCount(1), "1 wiadomość");
  for (const n of [2, 4, 5, 12, 22]) assert.equal(formatMessageCount(n), `${n} wiadomości`);
});
