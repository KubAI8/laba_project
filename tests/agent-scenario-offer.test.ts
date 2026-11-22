// Scenariusz z dziedziny Studio Nova: oferta dla klienta z Berlina (6 konsultacji, cena w EUR, ważna 14 dni).
// Prawdziwe narzędzia + prawdziwa pętla AI SDK; atrapy tylko dla modelu i sieci NBP.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateText, isStepCount } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { addDaysWarsaw, dataZaDni } from "../lib/current-time.ts";
import { waluty } from "../lib/nbp-rates.ts";
import { policzCene } from "../lib/price.ts";
import { MAX_STEPS, STUDIO_NOVA_INSTRUCTIONS } from "../lib/chat-instructions.ts";

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};
const call = (id: string, toolName: string, input: object) => ({
  content: [{ type: "tool-call" as const, toolCallId: id, toolName, input: JSON.stringify(input) }],
  finishReason: { unified: "tool-calls" as const, raw: "tool_calls" },
  usage,
  warnings: [],
});

test("oferta dla Berlina: cena → kurs NBP → data ważności → szkic", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ code: "EUR", currency: "euro", rates: [{ effectiveDate: "2026-11-16", mid: 4.4048 }] }),
  );

  // Atrapa „rozsądnego” modelu: najpierw zbiera dane (3 narzędzia), potem pisze.
  const script = [
    call("1", "policzCene", { ilosc: 6, cenaJednostkowaPLN: 150, rodzajCeny: "brutto", stawkaVatProc: 23 }),
    call("2", "waluty", { waluta: "EUR" }),
    call("3", "dataZaDni", { liczbaDni: 14 }),
    { content: [{ type: "text" as const, text: "Szkic oferty gotowy." }], finishReason: { unified: "stop" as const, raw: "stop" }, usage, warnings: [] },
  ];
  let step = 0;
  const model = new MockLanguageModelV4({ doGenerate: async () => script[step++] });

  const result = await generateText({
    model,
    instructions: STUDIO_NOVA_INSTRUCTIONS,
    prompt: "Klient z Berlina pyta o 6 konsultacji. Przygotuj ofertę z ceną w EUR, ważną 14 dni.",
    tools: { policzCene, waluty, dataZaDni },
    stopWhen: isStepCount(MAX_STEPS),
  });

  // Kolejność i liczba narzędzi: co najmniej dwa różne, w porządku „zbierz → twórz”.
  const used = result.steps.flatMap((s) => s.toolResults.map((r) => r.toolName));
  assert.deepEqual(used, ["policzCene", "waluty", "dataZaDni"]);

  const [price, rate, validUntil] = result.steps.flatMap((s) => s.toolResults.map((r) => r.output)) as [
    { sumaBruttoPLN: number },
    { kursSredniPLN: number; dataTabeliNBP: string },
    { data: string; liczbaDni: number },
  ];
  assert.equal(price.sumaBruttoPLN, 900);
  assert.equal(rate.kursSredniPLN, 4.4048);
  assert.equal(validUntil.data, addDaysWarsaw(14).data);

  // Ostatnie wywołanie modelu widzi wszystkie trzy wyniki — ma z czego napisać szkic.
  const lastPrompt = JSON.stringify(model.doGenerateCalls.at(-1)!.prompt);
  for (const fact of ["900", "4.4048", "2026-11-16", validUntil.data]) assert.ok(lastPrompt.includes(fact), fact);
  assert.equal(result.text, "Szkic oferty gotowy.");
});

test("instrukcja: oferta zagraniczna wskazuje wszystkie trzy narzędzia", () => {
  for (const name of ["policzCene", "waluty", "dataZaDni"]) assert.match(STUDIO_NOVA_INSTRUCTIONS, new RegExp(name));
});

test("dataZaDni: 14 dni od 16.11.2026 to poniedziałek 30.11.2026", () => {
  assert.deepEqual(addDaysWarsaw(14, new Date("2026-11-16T12:00:00Z")), {
    dzis: "2026-11-16",
    liczbaDni: 14,
    data: "2026-11-30",
    dzienTygodnia: "poniedziałek",
  });
});

test("dataZaDni: zmiana czasu (25.10.2026) nie przesuwa daty", () => {
  // 00:30 w Polsce 25.10 = 22:30 UTC 24.10; doba ma tu 25 h — dodawanie 24 h dałoby zły dzień.
  assert.equal(addDaysWarsaw(1, new Date("2026-10-24T22:30:00Z")).data, "2026-10-26");
  // Koniec miesiąca i roku.
  assert.equal(addDaysWarsaw(1, new Date("2026-12-31T12:00:00Z")).data, "2027-01-01");
});
