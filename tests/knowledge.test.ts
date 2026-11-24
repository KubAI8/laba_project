import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  KNOWLEDGE_DIR,
  MAX_CONTENT_LENGTH,
  MAX_PARAGRAPH_LENGTH,
  STAGE_HINTS,
  STAGE_NAMES,
  STAGE_PROGRESS,
  chunksLabel,
  deleteDocument,
  findDocumentsByTitle,
  formatAddedAt,
  listDocuments,
  parseDocument,
  sameTitle,
  saveDocumentText,
  FIXED_CHUNK_OVERLAP,
  FIXED_CHUNK_SIZE,
  splitDocument,
  splitFixed,
  splitIntoChunks,
  validateUpload,
} from "../lib/knowledge.ts";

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

test("dokumenty bazy wiedzy: każdy się parsuje, a cennik zawiera cenę konsultacji (jedyne źródło tej liczby)", async () => {
  const names = (await readdir(KNOWLEDGE_DIR)).filter((name) => name.endsWith(".md"));
  assert.ok(names.length >= 3);
  for (const name of names) {
    const doc = parseDocument(await readFile(`${KNOWLEDGE_DIR}/${name}`, "utf8"));
    assert.ok(doc, `${name} nie parsuje się na dokument`);
  }
  const cennik = parseDocument(await readFile(`${KNOWLEDGE_DIR}/cennik.md`, "utf8"));
  assert.match(cennik?.chunks.map((chunk) => chunk.content).join("\n") ?? "", /150 zł brutto/);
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
  assert.deepEqual(validateUpload({ title: " T ", content: " tekst " }), { ok: true, title: "T", content: "tekst", chunking: "paragraphs" });
});

test("sposób dzielenia: domyślnie akapity, można wybrać stałe kawałki, nieznana wartość to komunikat", () => {
  assert.equal(validateUpload({ title: "T", content: "x" }).ok && (validateUpload({ title: "T", content: "x" }) as any).chunking, "paragraphs");
  assert.equal((validateUpload({ title: "T", content: "x", chunking: "fixed" }) as any).chunking, "fixed");
  assert.equal((validateUpload({ title: "T", content: "x", chunking: "paragraphs" }) as any).chunking, "paragraphs");
  assert.deepEqual(validateUpload({ title: "T", content: "x", chunking: "zdania" }), {
    ok: false,
    message: "Nieznany sposób dzielenia tekstu. Wybierz „akapity” albo „stałe kawałki”.",
  });
});

// Tekst z unikalnymi znakami na każdej pozycji (bez spacji), żeby było widać dokładnie, co trafiło do którego kawałka.
const sequence = (length: number) => Array.from({ length }, (_, i) => String.fromCharCode(0x4e00 + i)).join("");

test("stałe kawałki: 300 znaków z zakładką 50 — kolejne okna co 250 znaków", () => {
  assert.equal(FIXED_CHUNK_SIZE, 300);
  assert.equal(FIXED_CHUNK_OVERLAP, 50);
  const text = sequence(700);
  const chunks = splitFixed(text);
  assert.deepEqual(chunks.map((chunk) => chunk.length), [300, 300, 200]);
  assert.equal(chunks[0], text.slice(0, 300));
  assert.equal(chunks[1], text.slice(250, 550));
  assert.equal(chunks[2], text.slice(500, 700));
  for (let i = 0; i + 1 < chunks.length; i++) {
    assert.equal(chunks[i].slice(-50), chunks[i + 1].slice(0, 50), `zakładka 50 znaków między kawałkiem ${i} a ${i + 1}`);
  }
});

test("stałe kawałki: nic nie ginie i nie powstaje kawałek będący w całości zakładką", () => {
  for (const length of [1, 50, 299, 300, 301, 549, 550, 551, 1000]) {
    const text = sequence(length);
    const chunks = splitFixed(text);
    const rebuilt = chunks.map((chunk, i) => (i === 0 ? chunk : chunk.slice(FIXED_CHUNK_OVERLAP))).join("");
    assert.equal(rebuilt, text, `długość ${length}: złożone z powrotem kawałki dają cały tekst`);
    if (chunks.length > 1) assert.ok(chunks.at(-1)!.length > FIXED_CHUNK_OVERLAP, `długość ${length}: ostatni kawałek niesie nowy tekst`);
  }
  assert.deepEqual(splitFixed(sequence(300)), [sequence(300)], "równo 300 znaków to jeden kawałek");
  assert.deepEqual(splitFixed("  \n\n "), []);
  assert.deepEqual(splitFixed(""), []);
});

test("splitDocument: akapity są domyślne i dają to samo co dotąd, stałe kawałki ignorują puste linie", () => {
  const text = "Pierwszy akapit.\n\nDrugi akapit.";
  assert.deepEqual(splitDocument(text), ["Pierwszy akapit.", "Drugi akapit."]);
  assert.deepEqual(splitDocument(text, "paragraphs"), splitIntoChunks(text));
  assert.deepEqual(splitDocument(text, "fixed"), [text], "krótki tekst to jeden kawałek, razem z pustą linią w środku");
});

test("chunksLabel: polska odmiana", () => {
  const labels = [1, 2, 4, 5, 12, 14, 22, 25].map(chunksLabel);
  assert.deepEqual(labels, ["1 fragment", "2 fragmenty", "4 fragmenty", "5 fragmentów", "12 fragmentów", "14 fragmentów", "22 fragmenty", "25 fragmentów"]);
});

// Minimalny zamiennik klienta bazy: zapamiętuje wywołania. Wstawienie do wskazanej tabeli albo uzupełnianie
// starych fragmentów może się nie udać; `pending` to stare fragmenty z pustym embeddingiem.
type StubOptions = {
  failOn?: "documents" | "chunks";
  failUpdate?: boolean;
  failDelete?: "documents" | "chunks";
  pending?: { id: number; content: string; document_id?: number }[];
  documents?: Record<string, unknown>[];
};
function stubDb({ failOn, failUpdate, failDelete, pending = [], documents = [] }: StubOptions = {}) {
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
          const listed = { data: documents, error: null };
          return {
            is: () => ({ limit: async () => ({ data: pending, error: null }) }),
            order: async () => listed,
            then: (resolve: (value: unknown) => void) => resolve(listed),
          };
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
          const outcome = () => Promise.resolve({ error: failDelete === table ? { message: "boom" } : null });
          return {
            eq(column: string, value: unknown) {
              calls.push({ table, op: "delete", arg: [column, value] });
              return outcome();
            },
            in(column: string, values: unknown) {
              calls.push({ table, op: "delete-in", arg: [column, values] });
              return outcome();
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
  assert.deepEqual(saved, { ok: true, documentId: 7, chunks: 2, backfilled: 0, replaced: 0 });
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
  assert.deepEqual(saved, { ok: true, documentId: 7, chunks: 1, backfilled: 2, replaced: 0 });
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

// ---------- dopracowany /upload: etapy, zastępowanie wersji, lista i usuwanie ----------

test("etapy importu: teksty postępu są takie, jak w formularzu, a każdy etap ma nazwę i podpowiedź", () => {
  assert.deepEqual(STAGE_PROGRESS, { split: "Dzielę tekst…", embed: "Tworzę embeddingi…", save: "Zapisuję…" });
  for (const stage of ["split", "embed", "save"] as const) {
    assert.ok(STAGE_NAMES[stage]);
    assert.match(STAGE_HINTS[stage], /^Co zrobić:/);
  }
});

test("saveDocumentText: tryb „stałe kawałki” dzieli po 300 znaków z zakładką, domyślnie zostają akapity", async () => {
  const text = sequence(700);
  const fixed = fakeEmbedder();
  const saved = await saveDocumentText(stubDb().db, "Długi", text, fixed.embed, { chunking: "fixed" });
  assert.deepEqual(saved.ok && saved.chunks, 3);
  assert.deepEqual(fixed.batches[0].map((piece) => piece.length), [300, 300, 200]);

  const byDefault = fakeEmbedder();
  await saveDocumentText(stubDb().db, "Długi", `${sequence(100)}\n\n${sequence(100)}`, byDefault.embed);
  assert.equal(byDefault.batches[0].length, 2, "bez wyboru — po akapitach, jak dotąd");
});

test("saveDocumentText: zgłasza etapy po kolei — dzielenie, embeddingi, zapis", async () => {
  const { db } = stubDb();
  const stages: string[] = [];
  const saved = await saveDocumentText(db, "Regulamin", "Akapit.", fakeEmbedder().embed, { onStage: (stage) => stages.push(stage) });
  assert.equal(saved.ok, true);
  assert.deepEqual(stages, ["split", "embed", "save"]);
});

test("saveDocumentText: błąd zawsze wskazuje etap — embeddingi, zapis, dzielenie", async () => {
  const embedFailed = await saveDocumentText(stubDb().db, "T", "Akapit.", fakeEmbedder(true).embed);
  const saveFailed = await saveDocumentText(stubDb({ failOn: "chunks" }).db, "T", "Akapit.", fakeEmbedder().embed);
  const nothingToSplit = await saveDocumentText(stubDb().db, "T", "\n\n", fakeEmbedder().embed);
  assert.deepEqual(
    [embedFailed, saveFailed, nothingToSplit].map((result) => (result.ok === false ? result.stage : "ok")),
    ["embed", "save", "split"],
  );
});

test("findDocumentsByTitle i sameTitle: ten sam tytuł bez względu na wielkość liter i spacje", async () => {
  assert.equal(sameTitle(" Cennik 2026 ", "cennik 2026"), true);
  assert.equal(sameTitle("Cennik", "Cennik 2026"), false);
  const { db } = stubDb({ documents: [{ id: 3, title: "cennik 2026" }, { id: 4, title: "FAQ" }, { id: 5, title: "Cennik 2026" }] });
  assert.deepEqual(await findDocumentsByTitle(db, "  CENNIK 2026"), { ok: true, ids: [3, 5] });
});

test("saveDocumentText z replaceIds: stara wersja znika dopiero po zapisie nowej, a jej puste embeddingi nie są liczone", async () => {
  const { db, calls } = stubDb({ pending: [{ id: 31, content: "ze starej wersji", document_id: 3 }, { id: 32, content: "z innego dokumentu", document_id: 9 }] });
  const { embed, batches } = fakeEmbedder();
  const saved = await saveDocumentText(db, "Cennik", "Nowa treść.", embed, { replaceIds: [3] });
  assert.deepEqual(saved, { ok: true, documentId: 7, chunks: 1, backfilled: 1, replaced: 1 });
  assert.deepEqual(batches[1], ["z innego dokumentu"], "fragment zastępowanej wersji nie dostaje embeddingu");

  const ops = calls.map((call) => `${call.table}:${call.op}`);
  assert.ok(ops.indexOf("chunks:insert") < ops.indexOf("chunks:delete-in"), "nowe fragmenty są zapisane, zanim stare znikną");
  assert.deepEqual(calls.find((call) => call.table === "chunks" && call.op === "delete-in")?.arg, ["document_id", [3]]);
  assert.deepEqual(calls.find((call) => call.table === "documents" && call.op === "delete-in")?.arg, ["id", [3]]);
});

test("saveDocumentText z replaceIds: gdy nie da się usunąć starej wersji, nowa jest wycofana, a komunikat mówi, że stara została", async () => {
  const { db, calls } = stubDb({ failDelete: "chunks" });
  const saved = await saveDocumentText(db, "Cennik", "Nowa treść.", fakeEmbedder().embed, { replaceIds: [3] });
  assert.equal(saved.ok, false);
  assert.match(saved.ok === false ? saved.message : "", /Poprzednia wersja została, a nowa nie została zapisana/);
  assert.ok(deletedDocument(calls), "nowy dokument (id 7) jest usunięty");
  assert.ok(!calls.some((call) => call.table === "documents" && call.op === "delete-in"), "stary dokument nietknięty");
});

test("listDocuments: tytuł, data dodania i liczba fragmentów; dokument bez fragmentów ma 0", async () => {
  const { db } = stubDb({
    documents: [
      { id: 2, title: "Cennik", created_at: "2026-11-22T13:05:00+00:00", chunks: [{ count: 3 }] },
      { id: 1, title: "Pusty", created_at: "2026-11-21T09:00:00+00:00", chunks: [] },
    ],
  });
  assert.deepEqual(await listDocuments(db), {
    ok: true,
    documents: [
      { id: 2, title: "Cennik", createdAt: "2026-11-22T13:05:00+00:00", chunks: 3 },
      { id: 1, title: "Pusty", createdAt: "2026-11-21T09:00:00+00:00", chunks: 0 },
    ],
  });
});

test("formatAddedAt: data po polsku w czasie Warszawy", () => {
  assert.match(formatAddedAt("2026-11-22T13:05:00Z"), /22\.11\.2026.*14:05/);
  assert.match(formatAddedAt("2026-07-01T10:00:00Z"), /^1\.07\.2026.*12:00/, "czas letni (UTC+2)");
});

test("deleteDocument: najpierw fragmenty, potem dokument; gdy fragmentów nie da się usunąć, dokument zostaje", async () => {
  const ok = stubDb();
  assert.deepEqual(await deleteDocument(ok.db, 5), { ok: true });
  assert.deepEqual(
    ok.calls.map((call) => `${call.table}:${JSON.stringify(call.arg)}`),
    ['chunks:["document_id",5]', 'documents:["id",5]'],
  );

  const failing = stubDb({ failDelete: "chunks" });
  assert.equal((await deleteDocument(failing.db, 5)).ok, false);
  assert.ok(!failing.calls.some((call) => call.table === "documents"), "dokument nietknięty");
});

test("trasy bazy wiedzy: sesja jest sprawdzana przed bazą i modelem (bez sesji — 401, zanim cokolwiek się dotknie)", async () => {
  for (const file of [
    "app/api/knowledge/upload/route.ts",
    "app/api/knowledge/documents/[id]/route.ts",
    "app/api/knowledge/search/route.ts",
    "app/api/knowledge/ingest/route.ts",
  ]) {
    const source = await readFile(file, "utf8");
    const session = source.indexOf("await requireSession()");
    assert.ok(session > 0, `${file} sprawdza sesję`);
    for (const touch of ["getSupabase()", "getEmbeddingModel()", "req.json()"]) {
      const at = source.indexOf(touch);
      assert.ok(at === -1 || at > session, `${file}: ${touch} dopiero po sprawdzeniu sesji`);
    }
  }
  const page = await readFile("app/upload/page.tsx", "utf8");
  assert.ok(page.indexOf("await getUser()") > 0 && page.indexOf("await getUser()") < page.indexOf("listDocuments(db)"), "lista dokumentów czytana dopiero po sprawdzeniu sesji");
});
