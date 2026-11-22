import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  KNOWLEDGE_DIR,
  MAX_CONTENT_LENGTH,
  MAX_PARAGRAPH_LENGTH,
  chunksLabel,
  parseDocument,
  saveDocumentText,
  splitIntoChunks,
  validateUpload,
} from "../lib/knowledge.ts";
import { CONSULTATION_PRICE_PLN } from "../lib/studio-nova.ts";

const SAMPLE = `# Cennik

> PROPOZYCJA do akceptacji.

## Konsultacja

- 45 minut.

## Pusta sekcja

## Faktury

Na życzenie.
`;

test("parseDocument: tytuł, sekcje jako fragmenty, bez uwag redakcyjnych i pustych sekcji", () => {
  const doc = parseDocument(SAMPLE);
  assert.equal(doc?.title, "Cennik");
  assert.deepEqual(
    doc?.chunks.map((chunk) => chunk.index),
    [0, 1],
  );
  assert.equal(doc?.chunks[0].content, "Cennik — Konsultacja\n- 45 minut.");
  assert.equal(doc?.chunks[1].content, "Cennik — Faktury\nNa życzenie.");
  assert.ok(doc?.chunks.every((chunk) => !chunk.content.includes("PROPOZYCJA")));
});

test("parseDocument: brak tytułu albo treści = null", () => {
  assert.equal(parseDocument("## Sekcja\ntekst"), null);
  assert.equal(parseDocument("# Tytuł\n\n## Pusta"), null);
});

test("dokumenty bazy wiedzy: każdy się parsuje, a cennik zgadza się z ceną w kodzie", async () => {
  const names = (await readdir(KNOWLEDGE_DIR)).filter((name) => name.endsWith(".md"));
  assert.ok(names.length >= 3);
  for (const name of names) {
    const doc = parseDocument(await readFile(`${KNOWLEDGE_DIR}/${name}`, "utf8"));
    assert.ok(doc, `${name} nie parsuje się na dokument`);
  }
  const cennik = parseDocument(await readFile(`${KNOWLEDGE_DIR}/cennik.md`, "utf8"));
  assert.match(cennik?.chunks.map((chunk) => chunk.content).join("\n") ?? "", new RegExp(`${CONSULTATION_PRICE_PLN} zł brutto`));
});

test("splitIntoChunks: jeden akapit = jeden fragment, krótkich nie łączy", () => {
  assert.deepEqual(splitIntoChunks("Pierwszy.\n\nDrugi.\r\n\r\n\n  \nTrzeci."), ["Pierwszy.", "Drugi.", "Trzeci."]);
  assert.deepEqual(splitIntoChunks("Linia 1\nLinia 2"), ["Linia 1\nLinia 2"]);
});

test("splitIntoChunks: akapit dłuższy niż 800 znaków dzieli na granicy zdania", () => {
  const sentence = "To jest zdanie testowe o stałej długości, które kończy się kropką. "; // 67 znaków
  const long = sentence.repeat(20).trim(); // ok. 1340 znaków
  assert.ok(long.length > MAX_PARAGRAPH_LENGTH);
  const chunks = splitIntoChunks(long);
  assert.ok(chunks.length >= 2);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= MAX_PARAGRAPH_LENGTH);
    assert.ok(chunk.endsWith("kropką."), "fragment kończy się całym zdaniem");
  }
  assert.equal(chunks.join(" "), long, "nic nie ginie przy podziale");
});

test("splitIntoChunks: zdanie bez kropek dłuższe niż 800 znaków tnie na spacji, nie w środku słowa", () => {
  const words = "słowo ".repeat(300).trim();
  const chunks = splitIntoChunks(words);
  assert.ok(chunks.length >= 2);
  assert.ok(chunks.every((chunk) => chunk.length <= MAX_PARAGRAPH_LENGTH && chunk.split(" ").every((word) => word === "słowo")));
});

test("validateUpload: pusty tytuł, pusta treść i za długa treść dostają komunikat", () => {
  assert.deepEqual(validateUpload({ title: "  ", content: "x" }), { ok: false, message: "Podaj tytuł dokumentu." });
  assert.deepEqual(validateUpload({ title: "T", content: " \n " }), { ok: false, message: "Wklej treść dokumentu." });
  assert.deepEqual(validateUpload(null), { ok: false, message: "Podaj tytuł dokumentu." });
  assert.equal(validateUpload({ title: "T", content: "a".repeat(MAX_CONTENT_LENGTH + 1) }).ok, false);
  assert.deepEqual(validateUpload({ title: " T ", content: " tekst " }), { ok: true, title: "T", content: "tekst" });
});

test("chunksLabel: polska odmiana", () => {
  const labels = [1, 2, 4, 5, 12, 14, 22, 25].map(chunksLabel);
  assert.deepEqual(labels, ["1 fragment", "2 fragmenty", "4 fragmenty", "5 fragmentów", "12 fragmentów", "14 fragmentów", "22 fragmenty", "25 fragmentów"]);
});

// Minimalny zamiennik klienta bazy: zapamiętuje wywołania. Wstawienie do wskazanej tabeli albo uzupełnianie
// starych fragmentów może się nie udać; `pending` to stare fragmenty z pustym embeddingiem.
function stubDb({ failOn, failUpdate, pending = [] }: { failOn?: "documents" | "chunks"; failUpdate?: boolean; pending?: { id: number; content: string }[] } = {}) {
  const calls: { table: string; op: string; arg?: unknown }[] = [];
  const db = {
    from(table: string) {
      return {
        insert(arg: unknown) {
          calls.push({ table, op: "insert", arg });
          const result = failOn === table ? { data: null, error: { message: "boom" } } : { data: { id: 7 }, error: null };
          return { select: () => ({ single: async () => result }), then: (resolve: (value: unknown) => void) => resolve(result) };
        },
        select() {
          return { is: () => ({ limit: async () => ({ data: pending, error: null }) }) };
        },
        update(arg: unknown) {
          return {
            eq(column: string, value: unknown) {
              calls.push({ table, op: "update", arg: [column, value, arg] });
              return Promise.resolve({ error: failUpdate ? { message: "boom" } : null });
            },
          };
        },
        delete() {
          return {
            eq(column: string, value: unknown) {
              calls.push({ table, op: "delete", arg: [column, value] });
              return Promise.resolve({ error: null });
            },
          };
        },
      };
    },
  };
  return { db: db as unknown as SupabaseClient, calls };
}

// Zamiennik modelu: wektor [długość tekstu] dla każdego tekstu; zapamiętuje, z czym go wołano.
function fakeEmbedder(fail = false) {
  const batches: string[][] = [];
  const embed = async (values: string[]) => {
    batches.push(values);
    if (fail) throw new Error("model nie odpowiada");
    return values.map((value) => [value.length]);
  };
  return { embed, batches };
}

const deletedDocument = (calls: { table: string; op: string; arg?: unknown }[]) =>
  calls.some((call) => call.table === "documents" && call.op === "delete" && JSON.stringify(call.arg) === '["id",7]');

test("saveDocumentText: wszystkie fragmenty nowego dokumentu jednym wywołaniem modelu, wektory trafiają do chunks", async () => {
  const { db, calls } = stubDb();
  const { embed, batches } = fakeEmbedder();
  const saved = await saveDocumentText(db, "Regulamin", "Akapit pierwszy.\n\nAkapit drugi.", embed);
  assert.deepEqual(saved, { ok: true, documentId: 7, chunks: 2, backfilled: 0 });
  assert.deepEqual(batches, [["Akapit pierwszy.", "Akapit drugi."]], "jedno wywołanie dla całego dokumentu");
  assert.deepEqual(calls[0], { table: "documents", op: "insert", arg: { title: "Regulamin" } });
  assert.deepEqual(calls[1].arg, [
    { document_id: 7, chunk_index: 0, content: "Akapit pierwszy.", embedding: [16] },
    { document_id: 7, chunk_index: 1, content: "Akapit drugi.", embedding: [13] },
  ]);
});

test("saveDocumentText: uzupełnia embeddingi starych fragmentów, które mają pustą kolumnę", async () => {
  const { db, calls } = stubDb({ pending: [{ id: 21, content: "Stary fragment." }, { id: 22, content: "Drugi stary." }] });
  const { embed, batches } = fakeEmbedder();
  const saved = await saveDocumentText(db, "Nowy", "Nowy akapit.", embed);
  assert.deepEqual(saved, { ok: true, documentId: 7, chunks: 1, backfilled: 2 });
  assert.deepEqual(batches[1], ["Stary fragment.", "Drugi stary."]);
  const updates = calls.filter((call) => call.op === "update").map((call) => call.arg);
  assert.deepEqual(updates, [
    ["id", 21, { embedding: [15] }],
    ["id", 22, { embedding: [12] }],
  ]);
});

test("saveDocumentText: gdy model embeddingów zawiedzie, nic nie trafia do bazy i jest komunikat po polsku", async () => {
  const { db, calls } = stubDb();
  const saved = await saveDocumentText(db, "Regulamin", "Akapit.", fakeEmbedder(true).embed);
  assert.equal(saved.ok, false);
  assert.match(saved.ok === false ? saved.message : "", /Nie udało się utworzyć embeddingów.*nie został zapisany/);
  assert.deepEqual(calls, [], "żadnego zapisu ani usuwania — dokument w ogóle nie powstał");
});

test("saveDocumentText: gdy zapis fragmentów się nie uda, dokument jest usuwany i jest komunikat po polsku", async () => {
  const { db, calls } = stubDb({ failOn: "chunks" });
  const saved = await saveDocumentText(db, "Regulamin", "Akapit.", fakeEmbedder().embed);
  assert.equal(saved.ok, false);
  assert.match(saved.ok === false ? saved.message : "", /Nie udało się zapisać dokumentu/);
  assert.ok(deletedDocument(calls));
});

test("saveDocumentText: gdy uzupełnienie starych fragmentów się nie uda, nowy dokument jest usuwany (bez „Zapisano”)", async () => {
  const { db, calls } = stubDb({ failUpdate: true, pending: [{ id: 21, content: "Stary." }] });
  const saved = await saveDocumentText(db, "Nowy", "Akapit.", fakeEmbedder().embed);
  assert.equal(saved.ok, false);
  assert.match(saved.ok === false ? saved.message : "", /starszych fragmentów.*nie został zapisany/);
  assert.ok(deletedDocument(calls));
});

test("saveDocumentText: gdy nie powstał dokument, nie zapisuje fragmentów", async () => {
  const { db, calls } = stubDb({ failOn: "documents" });
  const saved = await saveDocumentText(db, "Regulamin", "Akapit.", fakeEmbedder().embed);
  assert.equal(saved.ok, false);
  assert.ok(!calls.some((call) => call.table === "chunks"));
});
