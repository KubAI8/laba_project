// Żywy pasek stanu agenta: które narzędzie działa teraz i o co pyta, plus podpięcie w czacie i style.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { liveStatus } from "../lib/live-status.ts";
import { isRunningState } from "../lib/agent-phase.ts";

const tool = (name: string, state: string, input?: unknown) => ({ type: `tool-${name}`, toolCallId: `${name}-1`, state, input }) as never;

test("stan narzędzia w toku: wejście się układa albo gotowe bez wyniku; wynik i błąd to koniec", () => {
  assert.deepEqual(["input-streaming", "input-available", "output-available", "output-error"].map(isRunningState), [true, true, false, false]);
});

test("pasek: bez narzędzia w toku nic, a zwykły tekst i zakończone narzędzia nie liczą się", () => {
  assert.equal(liveStatus([]), null);
  assert.equal(liveStatus([{ type: "text", text: "Cześć" } as never]), null);
  assert.equal(liveStatus([tool("searchKnowledge", "output-available", { pytanie: "cennik" })]), null);
  assert.equal(liveStatus([tool("searchKnowledge", "output-error", { pytanie: "cennik" })]), null);
});

test("szczegóły: zapytanie do bazy w cudzysłowie, miasto, hasło, ilość; narzędzia bez szczegółu pokazują samą nazwę", () => {
  assert.deepEqual(liveStatus([tool("searchKnowledge", "input-available", { pytanie: "Ile kosztuje konsultacja?" })]), {
    tool: "searchKnowledge",
    detail: "„Ile kosztuje konsultacja?”",
  });
  assert.equal(liveStatus([tool("zacheta", "input-available", { temat: "pakiet Zespół" })])?.detail, "„pakiet Zespół”");
  assert.equal(liveStatus([tool("generujObraz", "input-available", { temat: "logo" })])?.detail, "„logo”");
  assert.equal(liveStatus([tool("pogoda", "input-available", { miasto: "Kraków" })])?.detail, "Kraków");
  assert.equal(liveStatus([tool("wikipedia", "input-available", { haslo: "Kopernik" })])?.detail, "Kopernik");
  assert.equal(liveStatus([tool("policzCene", "input-available", { ilosc: 6 })])?.detail, "6 szt.");
  assert.deepEqual(liveStatus([tool("czas", "input-available", { strefa: "Europe/Warsaw" })]), { tool: "czas", detail: null });
});

test("wejście w trakcie układania: brak wejścia albo puste pole to brak szczegółu, a rosnące zapytanie „wpisuje się” na żywo", () => {
  assert.equal(liveStatus([tool("searchKnowledge", "input-streaming")])?.detail, null);
  assert.equal(liveStatus([tool("searchKnowledge", "input-streaming", {})])?.detail, null);
  assert.equal(liveStatus([tool("searchKnowledge", "input-streaming", { pytanie: "  " })])?.detail, null);
  assert.equal(liveStatus([tool("searchKnowledge", "input-streaming", { pytanie: "cenn" })])?.detail, "„cenn”");
  assert.equal(liveStatus([tool("searchKnowledge", "input-streaming", "śmieci")])?.detail, null, "wejście nie jest obiektem");
  assert.equal(liveStatus([tool("policzCene", "input-streaming", { ilosc: "6" })])?.detail, null, "zły typ ilości");
});

test("ostatnie narzędzie w toku wygrywa, a długie zapytanie jest przycinane do 60 znaków z wielokropkiem", () => {
  const status = liveStatus([
    tool("czas", "output-available", {}),
    tool("pogoda", "input-available", { miasto: "Berlin" }),
    tool("wikipedia", "input-available", { haslo: "Kopernik" }),
  ]);
  assert.equal(status?.tool, "wikipedia");
  const long = liveStatus([tool("wikipedia", "input-available", { haslo: `${"a".repeat(80)}` })])?.detail ?? "";
  assert.equal(long.length, 60);
  assert.ok(long.endsWith("…"));
  assert.equal(liveStatus([tool("wikipedia", "input-available", { haslo: "dużo   spacji\n i  nowa linia" })])?.detail, "dużo spacji i nowa linia", "białe znaki zbite");
});

test("czat: pasek tylko gdy agent pracuje i narzędzie jest w toku, z sigilem i nazwą z istniejących map, jako dekoracja", () => {
  const chat = read("app/chat.tsx");
  assert.match(chat, /const live = isAgentWorking && lastAssistant \? liveStatus\(lastAssistant\.parts\) : null;/);
  assert.match(chat, /\{live && \([\s\S]{0,200}<div className="live-status" aria-hidden="true">\s*<span className="sigil">\{TOOL_LABELS\[live\.tool\] \?\? "◌"\}<\/span>\s*<span className="live-status-tool">\{toolDisplayName\(live\.tool\)\}<\/span>\s*\{live\.detail && <span className="live-status-detail">\{live\.detail\}<\/span>\}/);
});

test("style: obrys w barwie fazy, tekst w kolorze tekstu, długie zapytanie z wielokropkiem, nic się nie animuje", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const bar = css.match(/\.live-status \{([^}]*)\}/)?.[1] ?? "";
  assert.match(bar, /border: 1px solid color-mix\(in srgb, var\(--phase-color, var\(--ion\)\) 55%, transparent\);/);
  assert.match(bar, /color: var\(--text\);/, "tekst w kolorze tekstu, barwa fazy tylko na obrysie i poświacie");
  assert.match(css, /\.live-status-detail \{[^}]*text-overflow: ellipsis;[^}]*color: var\(--muted\);/);
  assert.ok(!/\.live-status[^{]*\{[^}]*animation/.test(css), "pasek nie ma własnej animacji (zmiana tylko przez treść)");
});
