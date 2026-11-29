// Żywy pasek stanu agenta: które narzędzie działa teraz i o co pyta, plus podpięcie w czacie i style.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { DONE_LINGER_MS, MIN_SHOW_MS, holdStep, liveStatus, type Held, type LiveStatus } from "../lib/live-status.ts";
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
  assert.match(chat, /const held = useHeldStatus\(live\);/, "pasek pokazuje stan przytrzymany, nie surowy");
  assert.match(
    chat,
    /\{held && \([\s\S]{0,200}<div className="live-status" data-done=\{held\.doneAt === null \? undefined : "true"\} aria-hidden="true">\s*<span className="sigil">\{TOOL_LABELS\[held\.status\.tool\] \?\? "◌"\}<\/span>\s*<span className="live-status-tool">\{toolDisplayName\(held\.status\.tool\)\}<\/span>\s*\{held\.status\.detail && <span className="live-status-detail">\{held\.status\.detail\}<\/span>\}\s*\{held\.doneAt !== null && <span className="live-status-check">✓<\/span>\}/,
  );
});

test("style: obrys w barwie fazy, tekst w kolorze tekstu, długie zapytanie z wielokropkiem, nic się nie animuje", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const bar = css.match(/\.live-status \{([^}]*)\}/)?.[1] ?? "";
  assert.match(bar, /border: 1px solid color-mix\(in srgb, var\(--phase-color, var\(--ion\)\) 55%, transparent\);/);
  assert.match(bar, /color: var\(--text\);/, "tekst w kolorze tekstu, barwa fazy tylko na obrysie i poświacie");
  assert.match(css, /\.live-status-detail \{[^}]*text-overflow: ellipsis;[^}]*color: var\(--muted\);/);
  assert.ok(!/\.live-status[^{]*\{[^}]*animation/.test(css), "pasek nie ma własnej animacji (zmiana tylko przez treść)");
  assert.match(css, /\.live-status\[data-done="true"\] \{\s*border-color: color-mix\(in srgb, var\(--ion\) 55%, transparent\);\s*box-shadow: none;/);
  assert.match(css, /\.live-status-check \{[^}]*color: var\(--ion\);/);
});

// ---- przytrzymanie: pigułka nie może migać, bo narzędzia kończą się w ułamku sekundy ----
const A: LiveStatus = { tool: "searchKnowledge", detail: "„cennik”" };
const B: LiveStatus = { tool: "policzCene", detail: "6 szt." };
const shown = (status: LiveStatus, since: number, doneAt: number | null = null): Held => ({ status, since, doneAt });

test("przytrzymanie: minimalne czasy są takie, żeby dało się przeczytać (≥ 1 s widoczności i krótkie ✓ po końcu)", () => {
  assert.ok(MIN_SHOW_MS >= 1000 && MIN_SHOW_MS <= 3000);
  assert.ok(DONE_LINGER_MS >= 300 && DONE_LINGER_MS <= MIN_SHOW_MS);
});

test("przytrzymanie: nic nie jest widoczne bez stanu; nowe narzędzie pokazuje się od razu", () => {
  assert.deepEqual(holdStep(null, null, 0), { next: null, recheckIn: null });
  assert.deepEqual(holdStep(null, A, 100), { next: shown(A, 100), recheckIn: null });
});

test("przytrzymanie: to samo narzędzie w toku tylko odświeża szczegół (rosnące zapytanie), nie zaczyna odliczania od nowa", () => {
  const typing = { tool: "searchKnowledge", detail: "„cennik wszystkie usł”" };
  assert.deepEqual(holdStep(shown(A, 100), typing, 400), { next: shown(typing, 100), recheckIn: null });
});

test("przytrzymanie: błyskawicznie zakończone narzędzie zostaje do końca minimalnego czasu ze znaczkiem ✓, potem znika", () => {
  // Narzędzie skończyło się po 100 ms, minimalny czas 1600 ms liczony od początku pokazywania.
  const finished = holdStep(shown(A, 0), null, 100);
  assert.deepEqual(finished, { next: shown(A, 0, 100), recheckIn: MIN_SHOW_MS - 100 });
  assert.deepEqual(holdStep(finished.next, null, MIN_SHOW_MS - 1), { next: shown(A, 0, 100), recheckIn: 1 });
  assert.deepEqual(holdStep(finished.next, null, MIN_SHOW_MS), { next: null, recheckIn: null });
});

test("przytrzymanie: długo trwające narzędzie po końcu zostaje jeszcze krótko ze znaczkiem ✓", () => {
  const finished = holdStep(shown(A, 0), null, 5000);
  assert.deepEqual(finished, { next: shown(A, 0, 5000), recheckIn: DONE_LINGER_MS });
  assert.deepEqual(holdStep(finished.next, null, 5000 + DONE_LINGER_MS), { next: null, recheckIn: null });
});

test("przytrzymanie: kolejne narzędzie czeka na swoją kolej do końca minimalnego czasu poprzedniego, potem wskakuje", () => {
  const waiting = holdStep(shown(A, 0), B, 500);
  assert.deepEqual(waiting, { next: shown(A, 0, 500), recheckIn: MIN_SHOW_MS - 500 }, "poprzednie zostaje, oznaczone jako skończone");
  assert.deepEqual(holdStep(waiting.next, B, MIN_SHOW_MS), { next: shown(B, MIN_SHOW_MS), recheckIn: null });
  // Poprzednie widziane już dość długo: następne wskakuje od razu.
  assert.deepEqual(holdStep(shown(A, 0), B, MIN_SHOW_MS + 50), { next: shown(B, MIN_SHOW_MS + 50), recheckIn: null });
});

test("przytrzymanie: to samo narzędzie uruchomione ponownie po zakończeniu też czeka na koniec minimalnego czasu", () => {
  assert.deepEqual(holdStep(shown(A, 0, 300), A, 700), { next: shown(A, 0, 300), recheckIn: MIN_SHOW_MS - 700 });
});

test("hak: krok liczony ze świeżego stanu, timer sprawdza ponownie dokładnie wtedy, gdy trzeba, i jest sprzątany", () => {
  const hook = read("app/use-held-status.ts");
  assert.match(hook, /holdStep\(heldRef\.current, live, Date\.now\(\)\)/);
  assert.match(hook, /if \(recheckIn !== null\) timer = setTimeout\(step, recheckIn\);/);
  assert.match(hook, /return \(\) => clearTimeout\(timer\);/);
  assert.match(hook, /\[live\?\.tool, live\?\.detail\]/, "zależność od pól, nie od nowego obiektu");
});
