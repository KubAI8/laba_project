import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { KNOWLEDGE_DIR, parseDocument } from "../lib/knowledge.ts";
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
