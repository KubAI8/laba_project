// Wersja B: trzy kolumny na szerokim ekranie (historia · scena · kroki i źródła), a na wąskim układ jak w wersji A.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const chat = read("app/chat.tsx");
const css = read("app/globals.css");
const layout = css.slice(css.indexOf("/* ---------- wersja B:"));

test("czat: przestrzeń robocza z paskiem bocznym po lewej, sceną pośrodku i panelem odpowiedzi po prawej (tylko w trybie Rozmowa)", () => {
  assert.match(chat, /<main className="app app-b">/);
  const workspace = chat.indexOf('<div className={`workspace');
  const sidebar = chat.indexOf("<ChatSidebar currentId={conversationId} refreshKey={answerTick} />");
  const stage = chat.indexOf('<div className="stage">');
  const tabs = chat.indexOf('<div className="tabs-bar">');
  const panel = chat.indexOf("<AnswerPanel");
  assert.ok(workspace > 0 && workspace < sidebar && sidebar < stage && stage < tabs && tabs < panel, "kolejność: workspace, pasek, scena z zakładkami, panel");
  assert.match(chat, /\{mode === "chat" && \(\s*<AnswerPanel/);
  assert.match(chat, /workspace-no-panel/, "w trybach Analiza i Podróż nie ma pustej trzeciej kolumny");
});

test("panel odpowiedzi używa tego samego filtra „zacytowane” co kopia pod odpowiedzią, a kopia inline zostaje (wąski ekran i starsze odpowiedzi)", () => {
  assert.match(chat, /filterCitedSources\(collectKnowledgeSources\(lastAssistant\.parts\), answerTextOf\(lastAssistant\)\)/);
  assert.match(chat, /filterCitedSources\(collectKnowledgeSources\(message\.parts\), answerText\)/, "kopia inline bez zmian");
  assert.match(chat, /<KnowledgeSources sources=\{knowledgeSources\} \/>/);
  assert.match(chat, /message\.id === lastAssistant\?\.id \? " msg-panelled" : ""/, "inline chowa się tylko przy ostatniej odpowiedzi");
  assert.match(chat, /className="msg-steps"/);
  assert.match(chat, /className="msg-websources"/);
  assert.match(read("app/answer-panel.tsx"), /<KnowledgeSources sources=\{knowledgeSources\}( constellation)? \/>/);
});

test("panel odpowiedzi pokazuje zapytania do bazy (treść i `ile`), żeby było widać, o co agent pytał", () => {
  const panel = read("app/answer-panel.tsx");
  assert.match(panel, /<strong>Zapytania do bazy<\/strong>/);
  assert.match(panel, /query\.ile \? <span className="msg-meta"> · ile: \{query\.ile\}<\/span> : null/);
  assert.match(chat, /collectKnowledgeQueries\(lastAssistant\.parts\)/);
  assert.match(chat, /queries=\{panelQueries\}/);
});

test("pasek boczny: lista z /api/conversations tylko na szerokim ekranie, bieżąca rozmowa podświetlona, link do /history, drugi odczyt po tytule od modelu", () => {
  const sidebar = read("app/chat-sidebar.tsx");
  assert.match(sidebar, /fetch\("\/api\/conversations", \{ cache: "no-store" \}\)/);
  assert.match(sidebar, /window\.matchMedia\(WIDE_QUERY\)\.matches/);
  assert.match(sidebar, /const WIDE_QUERY = "\(min-width: 1180px\)"/);
  assert.match(sidebar, /aria-current=\{item\.id === currentId \? "page" : undefined\}/);
  assert.match(sidebar, /href="\/history"/);
  assert.match(sidebar, /setTimeout\(load, LATE_REFRESH_MS\)/);
  assert.match(sidebar, /href=\{`\/\?c=\$\{item\.id\}`\}/, "kliknięcie otwiera rozmowę tak jak /history");
});

test("odświeżenie listy po odpowiedzi idzie przez endpoint, a nie router.refresh() (ryzyko zmiany klucza czatu w trakcie rozmowy)", () => {
  assert.ok(!chat.includes("router.refresh"), "czat nie odświeża całej strony serwerowej");
  assert.match(chat, /setAnswerTick\(\(tick\) => tick \+ 1\)/);
  assert.ok(!read("app/page.tsx").includes("listConversations"), "app/page.tsx bez zmian — lista nie jest ładowana przy każdym renderze czatu");
});

test("CSS wersji B: trzy kolumny od 1180 px, boczne kolumny przyklejone pod dokiem, na wąskim ekranie ukryte", () => {
  assert.match(layout, /\.side \{\s*display: none;/);
  const media = layout.slice(layout.indexOf("@media (min-width: 1180px)"));
  assert.match(media, /\.app-b \{\s*max-width: 1360px;/);
  assert.match(media, /grid-template-columns: 250px minmax\(0, 1fr\) 300px;/);
  assert.match(media, /\.workspace-no-panel \{\s*grid-template-columns: 250px minmax\(0, 1fr\);/);
  assert.match(media, /\.side \{\s*display: block;\s*position: sticky;\s*top: 104px;\s*max-height: calc\(100vh - 128px\);\s*overflow-y: auto;/);
  assert.match(media, /\.msg-panelled \.msg-steps,\s*\.msg-panelled \.msg-websources,\s*\.msg-panelled \.kb-sources \{\s*display: none;/);
  assert.ok(layout.indexOf(".side {") < layout.indexOf("@media (min-width: 1180px)"), "domyślnie (wąski ekran) boczne kolumny są ukryte");
  assert.match(css, /\.app \{\s*max-width: 920px;/, "bazowa szerokość kolumny bez zmian — szerokość B to modyfikator w media query");
});
