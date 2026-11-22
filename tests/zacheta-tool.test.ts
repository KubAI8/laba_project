// Narzędzie zacheta: limit „raz w rozmowie” z historii (bez tokenów), blokada po roast, źródło tylko z dokumentu zachęt.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { convertToModelMessages, type ModelMessage, type UIMessage } from "ai";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  PROMO_DOCUMENT_TITLE,
  ZACHETA_GUIDELINES,
  createZachetaTool,
  lookupEncouragement,
  roastedThisTurn,
  wasEncouragementShown,
} from "../lib/zacheta-tool.ts";
import { parseDocument } from "../lib/knowledge.ts";
import { STUDIO_NOVA_INSTRUCTIONS } from "../lib/chat-instructions.ts";

const user = (text: string) => ({ role: "user", content: text }) as ModelMessage;
const call = (toolName: string) => ({ role: "assistant", content: [{ type: "tool-call", toolCallId: "c1", toolName, input: {} }] }) as ModelMessage;
const result = (toolName: string, value: unknown) =>
  ({ role: "tool", content: [{ type: "tool-result", toolCallId: "c1", toolName, output: { type: "json", value } }] }) as ModelMessage;

const CHUNKS = [
  { content: "Promocje i zachęty — Płatność za cały rok\nPrzy płatności za cały rok z góry udzielamy 10% rabatu.", chunk_index: 0 },
  { content: "Promocje i zachęty — Rozmowa wstępna\nBezpłatna rozmowa z doradcą.", chunk_index: 1 },
];
function promoDb({ docs = [{ id: 5, title: PROMO_DOCUMENT_TITLE }], chunks = CHUNKS, docsError = false, chunksError = false } = {}) {
  const db = {
    from(table: string) {
      return {
        select() {
          if (table === "documents") return Promise.resolve({ data: docs, error: docsError ? { message: "boom" } : null });
          return { in: () => ({ order: () => ({ limit: async () => ({ data: chunks, error: chunksError ? { message: "boom" } : null }) }) }) };
        },
      };
    },
  };
  return db as unknown as SupabaseClient;
}

const shownEarlier: ModelMessage[] = [user("Ile kosztuje Zespół?"), call("zacheta"), result("zacheta", { uzyta: true, zachety: ["…"] })];

test("zachęta: wynik z dokumentu „Promocje i zachęty”, z wytycznymi (jedno zdanie, delikatnie) i ptaszkiem uzyta: true", async () => {
  const out = (await lookupEncouragement(promoDb(), "pakiet Zespół", [user("Ile kosztuje Zespół?")], { offered: false })) as any;
  assert.equal(out.uzyta, true);
  assert.equal(out.zrodlo, PROMO_DOCUMENT_TITLE);
  assert.equal(out.zachety.length, 2);
  assert.match(out.zachety[0], /10% rabatu/);
  assert.equal(out.uwaga, ZACHETA_GUIDELINES);
  assert.match(ZACHETA_GUIDELINES, /NAJWYŻEJ JEDNĄ[\s\S]*jedno zdanie[\s\S]*delikatnie[\s\S]*bez nacisku i obietnic/);
});

test("zachęta: tytuł dokumentu dopasowany bez względu na wielkość liter", async () => {
  const out = (await lookupEncouragement(promoDb({ docs: [{ id: 9, title: "promocje i zachęty " }] }), "x", [user("?")], { offered: false })) as any;
  assert.equal(out.uzyta, true);
});

test("ptaszek z historii: tylko wcześniejszy wynik z uzyta: true liczy się jako „już była” (oba kształty wyniku)", () => {
  assert.equal(wasEncouragementShown(shownEarlier), true);
  const bare = { role: "tool", content: [{ type: "tool-result", toolCallId: "c", toolName: "zacheta", output: { uzyta: true } }] } as unknown as ModelMessage;
  assert.equal(wasEncouragementShown([bare]), true, "goły obiekt zamiast { type, value }");
  assert.equal(wasEncouragementShown([user("a"), call("zacheta"), result("zacheta", { uzyta: false, zachety: [] })]), false, "wcześniejsze „brak” nie blokuje");
  assert.equal(wasEncouragementShown([user("a"), call("searchKnowledge"), result("searchKnowledge", { uzyta: true })]), false, "inne narzędzie");
  assert.equal(wasEncouragementShown([]), false);
});

test("limit: druga zachęta w tej samej rozmowie — „Nie dopisuj”, bez zapytania do bazy", async () => {
  let queried = false;
  const db = { from: () => ((queried = true), {}) } as unknown as SupabaseClient;
  const out = (await lookupEncouragement(db, "x", [...shownEarlier, user("A ile kosztuje Firma?")], { offered: false })) as any;
  assert.equal(out.uzyta, false);
  assert.deepEqual(out.zachety, []);
  assert.match(out.powod, /w tej rozmowie zachęta już była/i);
  assert.equal(out.uwaga, "Nie dopisuj żadnej zachęty.");
  assert.equal(queried, false, "limit sprawdzany przed bazą");
});

test("limit w jednej odpowiedzi: drugie wywołanie w tej samej odpowiedzi nic nie zwraca", async () => {
  const state = { offered: false };
  const messages = [user("Ile kosztuje Zespół?")];
  assert.equal(((await lookupEncouragement(promoDb(), "x", messages, state)) as any).uzyta, true);
  const second = (await lookupEncouragement(promoDb(), "x", messages, state)) as any;
  assert.equal(second.uzyta, false);
  assert.match(second.powod, /w tej odpowiedzi/i);
});

test("roast: w bieżącej odpowiedzi blokuje zachętę, ale roast z wcześniejszej tury nie", async () => {
  const roastNow = [user("Ile kosztuje?"), call("roastMe"), result("roastMe", { zasady: [] })];
  assert.equal(roastedThisTurn(roastNow.slice(1)), true);
  const blocked = (await lookupEncouragement(promoDb(), "x", roastNow, { offered: false })) as any;
  assert.equal(blocked.uzyta, false);
  assert.match(blocked.powod, /roast/);

  const roastBefore = [user("Roast mnie"), call("roastMe"), result("roastMe", {}), user("Ile kosztuje Zespół?")];
  assert.equal(((await lookupEncouragement(promoDb(), "x", roastBefore, { offered: false })) as any).uzyta, true);
});

test("źródło zachęt: brak bazy = blad, brak dokumentu lub pusty dokument = „Nie dopisuj”, błąd bazy = blad", async () => {
  const messages = [user("Ile kosztuje?")];
  assert.match(((await lookupEncouragement(null, "x", messages, { offered: false })) as any).blad, /Nie dopisuj/);
  const noDoc = (await lookupEncouragement(promoDb({ docs: [{ id: 1, title: "Cennik" }] }), "x", messages, { offered: false })) as any;
  assert.equal(noDoc.uzyta, false);
  assert.match(noDoc.powod, /nie ma dokumentu „Promocje i zachęty”/);
  const empty = (await lookupEncouragement(promoDb({ chunks: [] }), "x", messages, { offered: false })) as any;
  assert.match(empty.powod, /jest pusty/);
  for (const broken of [promoDb({ docsError: true }), promoDb({ chunksError: true })]) {
    const out = (await lookupEncouragement(broken, "x", messages, { offered: false })) as any;
    assert.match(out.blad, /Nie dopisuj/);
  }
});

test("ptaszek przeżywa prawdziwą konwersję historii czatu (UIMessage → wiadomości dla modelu)", async () => {
  const ui: UIMessage[] = [
    { id: "1", role: "user", parts: [{ type: "text", text: "Ile kosztuje Zespół?" }] },
    {
      id: "2",
      role: "assistant",
      parts: [
        { type: "step-start" },
        { type: "tool-zacheta", toolCallId: "t1", state: "output-available", input: { temat: "Zespół" }, output: { uzyta: true, zachety: ["10% rabatu"] } },
        { type: "text", text: "Szkic." },
      ],
    } as UIMessage,
    { id: "3", role: "user", parts: [{ type: "text", text: "A Firma?" }] },
  ];
  const messages = await convertToModelMessages(ui, { tools: { zacheta: createZachetaTool(null) } });
  assert.equal(wasEncouragementShown(messages), true);
  const out = (await lookupEncouragement(promoDb(), "Firma", messages, { offered: false })) as any;
  assert.match(out.powod, /w tej rozmowie zachęta już była/i);
});

test("instrukcja: zacheta wołana równolegle z searchKnowledge, jedno zdanie, to jedyny wyjątek od „tylko to, o co pytano”", () => {
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /Zachęta \(narzędzie zacheta\):[\s\S]*RÓWNOLEGLE z searchKnowledge, w tym samym kroku/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /ani w trybie roast/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /najwyżej jedną zachętę[\s\S]*jedno zdanie[\s\S]*bez nacisku i obietnic/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /Tylko ten jeden wyjątek wolno\s+od zasady „odpowiadaj tylko na to, o co pytano”/);
  assert.match(STUDIO_NOVA_INSTRUCTIONS, /poza jedną zachętą z narzędzia zacheta/);
});

test("zachęty: dokument w docs/baza-wiedzy parsuje się, ma tytuł narzędzia, a narzędzie jest zarejestrowane w trasie z ikoną", async () => {
  const doc = parseDocument(await readFile("docs/baza-wiedzy/promocje-i-zachety.md", "utf8"));
  assert.equal(doc?.title, PROMO_DOCUMENT_TITLE);
  assert.match(doc?.chunks.map((chunk) => chunk.content).join("\n") ?? "", /10% rabatu/);
  assert.match(await readFile("app/api/agent/route.ts", "utf8"), /zacheta: createZachetaTool\(db\)/);
  assert.match(await readFile("app/chat.tsx", "utf8"), /zacheta: "🎁"/);
});
