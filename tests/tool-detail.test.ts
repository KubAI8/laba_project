// Szczegóły kroków agenta: co zrobiło narzędzie (np. zapytanie do bazy) i zgodność z podziałem na kroki z toolSteps.
import { test } from "node:test";
import assert from "node:assert/strict";
import { stepInfos, toolDetail } from "../lib/tool-detail.ts";
import { toolSteps } from "../lib/tool-labels.ts";

const tool = (name: string, state: string, input?: unknown) => ({ type: `tool-${name}`, toolCallId: `${name}-${Math.random()}`, state, input }) as never;
const stepStart = { type: "step-start" } as never;
const text = { type: "text", text: "Odpowiedź" } as never;
const source = { type: "source-url", sourceId: "s1", url: "https://example.com" } as never;

test("szczegóły: zapytanie do bazy w cudzysłowie, miasto, hasło, ilość; narzędzia bez szczegółu pokazują samą nazwę", () => {
  assert.equal(toolDetail("searchKnowledge", { pytanie: "Ile kosztuje konsultacja?" }), "„Ile kosztuje konsultacja?”");
  assert.equal(toolDetail("zacheta", { temat: "pakiet Zespół" }), "„pakiet Zespół”");
  assert.equal(toolDetail("generujObraz", { temat: "logo" }), "„logo”");
  assert.equal(toolDetail("pogoda", { miasto: "Kraków" }), "Kraków");
  assert.equal(toolDetail("wikipedia", { haslo: "Kopernik" }), "Kopernik");
  assert.equal(toolDetail("policzCene", { ilosc: 6 }), "6 szt.");
  assert.equal(toolDetail("czas", { strefa: "Europe/Warsaw" }), null);
  assert.equal(toolDetail("nieznane", { cokolwiek: 1 }), null);
});

test("wejście w trakcie układania: brak, puste albo złego typu daje brak szczegółu, a rosnące zapytanie „wpisuje się”", () => {
  for (const input of [undefined, null, {}, { pytanie: "  " }, "śmieci", 7]) assert.equal(toolDetail("searchKnowledge", input), null);
  assert.equal(toolDetail("searchKnowledge", { pytanie: "cenn" }), "„cenn”");
  assert.equal(toolDetail("policzCene", { ilosc: "6" }), null, "zły typ ilości");
});

test("długie zapytanie jest przycinane do 60 znaków z wielokropkiem, a białe znaki zbite", () => {
  const long = toolDetail("wikipedia", { haslo: "a".repeat(80) }) ?? "";
  assert.equal(long.length, 60);
  assert.ok(long.endsWith("…"));
  assert.equal(toolDetail("wikipedia", { haslo: "dużo   spacji\n i  nowa linia" }), "dużo spacji i nowa linia");
});

test("kroki: szczegóły narzędzi w kolejności wywołań, szczegół z pierwszego wywołania danego narzędzia, a „w toku” liczy się z dowolnego", () => {
  const infos = stepInfos([
    stepStart,
    tool("searchKnowledge", "output-available", { pytanie: "cennik" }),
    tool("zacheta", "output-available", { temat: "pakiet" }),
    stepStart,
    tool("pogoda", "output-available", { miasto: "Kraków" }),
    tool("pogoda", "input-available", { miasto: "Berlin" }),
    stepStart,
    text,
    stepStart,
    tool("czas", "input-streaming"),
  ]);
  assert.deepEqual(infos, [
    { details: ["„cennik”", "„pakiet”"], running: false },
    { details: ["Kraków"], running: true },
    { details: [], running: true },
  ]);
});

test("zgodność z toolSteps: tyle samo kroków w tej samej kolejności (prawa kolumna łączy je indeksami), także z wyszukiwaniem w sieci", () => {
  const scenarios = [
    [],
    [text],
    [stepStart, tool("czas", "output-available", {}), stepStart, text, stepStart, tool("pogoda", "output-available", { miasto: "X" })],
    [stepStart, source, stepStart, tool("waluty", "output-available", {})],
    [stepStart, tool("kalkulator", "output-available", {}), source, stepStart, text],
    [tool("czas", "output-available", {}), tool("dataZaDni", "output-available", {}), stepStart, tool("waluty", "input-available", {})],
  ];
  for (const parts of scenarios) {
    const steps = toolSteps({ parts });
    const infos = stepInfos(parts);
    assert.equal(infos.length, steps.length, JSON.stringify(parts.map((part) => (part as { type: string }).type)));
  }
});

test("lista kroków po prawej: szczegóły pod nazwą kroku, znacznik „w toku” z danych, a czat przekazuje opis tych samych kroków", async () => {
  const { read } = await import("./helpers.ts");
  const panel = read("app/answer-panel.tsx");
  assert.match(panel, /<li key=\{index\} data-running=\{stepInfos\[index\]\?\.running \? "true" : undefined\}>/);
  assert.match(panel, /<span className="step-detail">\{stepInfos\[index\]\.details\.join\(" · "\)\}<\/span>/);
  assert.match(panel, /stepInfos = \[\],/, "bez opisów lista działa jak dotąd");
  const chat = read("app/chat.tsx");
  assert.match(chat, /const panelStepInfos = lastAssistant \? stepInfos\(lastAssistant\.parts\) : \[\];/);
  assert.match(chat, /steps=\{panelSteps\}[\s\S]*?stepInfos=\{panelStepInfos\}/);
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\.step-detail \{[^}]*font-family: var\(--mono\);[^}]*color: var\(--muted\);/);
  const motion = css.slice(css.indexOf("@media (prefers-reduced-motion: no-preference)"));
  assert.match(motion, /\.panel-steps li\[data-running="true"\]::before \{\s*animation: node-pulse 1s ease-in-out infinite;/, "pulsowanie tylko w bloku ruchu, dla kroku w toku");
});

test("czat nie ma już dolnego paska stanu ani logiki przytrzymania (zastąpione listą kroków i zegarem w nagłówku)", async () => {
  const { read } = await import("./helpers.ts");
  const chat = read("app/chat.tsx");
  assert.doesNotMatch(chat, /liveStatus|useHeldStatus|live-status/);
  assert.doesNotMatch(read("app/nexus.css"), /\.live-status/);
});
