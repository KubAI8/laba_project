// Zapis rozmów: co trafia do bazy, w jakiej kolejności i bez obrazów.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { UIMessage } from "ai";
import {
  IMAGE_PLACEHOLDER,
  buildExchangeRows,
  isConversationId,
  messageContent,
  rowsToMessages,
  titleFromText,
} from "../lib/conversations.ts";

type Part = UIMessage["parts"][number];
const text = (value: string) => ({ type: "text", text: value }) as Part;

test("treść: tekst z kilku kroków łączy się w jedną wiadomość", () => {
  assert.equal(messageContent({ parts: [text("Pierwsze."), { type: "step-start" } as Part, text("Drugie.")] }), "Pierwsze.\n\nDrugie.");
});

test("treść: zdjęcie użytkownika to dopisek [obraz], bez base64", () => {
  const photo = { type: "file", mediaType: "image/jpeg", url: "data:image/jpeg;base64,AAAA" } as unknown as Part;
  const content = messageContent({ parts: [text("Co to jest?"), photo] });
  assert.equal(content, `Co to jest?\n\n${IMAGE_PLACEHOLDER}`);
  assert.ok(!content.includes("base64"));
});

test("treść: obraz z generujObraz to dopisek, a wynik w toku nie", () => {
  const done = { type: "tool-generujObraz", state: "output-available", output: { url: "data:image/png;base64,AAAA" } } as unknown as Part;
  const pending = { type: "tool-generujObraz", state: "input-available", input: {} } as unknown as Part;
  assert.equal(messageContent({ parts: [done, text("Gotowe.")] }), `${IMAGE_PLACEHOLDER}\n\nGotowe.`);
  assert.equal(messageContent({ parts: [pending] }), "");
});

test("treść: wywołania innych narzędzi nie wchodzą do bazy", () => {
  const weather = { type: "tool-pogoda", state: "output-available", input: {}, output: { temp: 12 } } as unknown as Part;
  assert.equal(messageContent({ parts: [weather, text("Będzie 12°C.")] }), "Będzie 12°C.");
});

test("tytuł: jedna linia i limit długości", () => {
  assert.equal(titleFromText("  Ile   kosztuje\nkonsultacja? "), "Ile kosztuje konsultacja?");
  const long = titleFromText("a".repeat(200));
  assert.equal(long.length, 60);
  assert.ok(long.endsWith("…"));
  assert.equal(titleFromText("   "), "Nowa rozmowa");
});

test("kolejność: pytanie i odpowiedź dostają kolejne numery po ostatniej wiadomości", () => {
  const rows = buildExchangeRows("c1", 4, "Pytanie", "Odpowiedź");
  assert.deepEqual(
    rows.map((row) => [row.role, row.position]),
    [["user", 5], ["assistant", 6]],
  );
  assert.deepEqual(buildExchangeRows("c1", 0, "a", "b").map((row) => row.position), [1, 2]);
});

test("id rozmowy: tylko uuid", () => {
  assert.equal(isConversationId("0b9f6f0e-6f52-4a53-9d58-0f6d6a1b2c3d"), true);
  for (const bad of ["", "1", "../etc/passwd", "0b9f6f0e-6f52-4a53-9d58-0f6d6a1b2c3d; drop table", 5, null, undefined]) {
    assert.equal(isConversationId(bad), false);
  }
});

test("odczyt: wiersze z bazy wracają jako wiadomości czatu, obce role są pomijane", () => {
  const messages = rowsToMessages([
    { id: "1", role: "user", content: "Cześć" },
    { id: "2", role: "system", content: "obce" },
    { id: "3", role: "assistant", content: "Hej" },
  ]);
  assert.deepEqual(messages, [
    { id: "1", role: "user", parts: [{ type: "text", text: "Cześć" }] },
    { id: "3", role: "assistant", parts: [{ type: "text", text: "Hej" }] },
  ]);
});
