// Historia jako oś czasu: grupowanie po dniach w strefie Warszawy, etykiety dni, godziny, rozmiar węzła, podpięcie i style.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { dayKey, dayLabel, groupByDay, nodeSize, timeLabel } from "../lib/history-timeline.ts";

test("dzień i godzina liczone w Warszawie, nie w UTC (granica północy i zmiana czasu)", () => {
  // 23:30 UTC w listopadzie to już 00:30 następnego dnia w Warszawie (CET = UTC+1).
  assert.equal(dayKey("2026-11-28T23:30:00Z"), "2026-11-29");
  assert.equal(timeLabel("2026-11-28T23:30:00Z"), "00:30");
  // Latem (CEST = UTC+2): 22:30 UTC to 00:30 następnego dnia.
  assert.equal(dayKey("2026-07-01T22:30:00Z"), "2026-07-02");
  assert.equal(timeLabel("2026-07-01T22:30:00Z"), "00:30");
  assert.equal(dayKey("2026-11-29T10:00:00Z"), "2026-11-29");
  assert.equal(timeLabel("2026-11-29T15:06:00Z"), "16:06");
});

test("etykiety dni: Dziś, Wczoraj, a dalej dzień tygodnia z datą (z rokiem tylko w innym roku)", () => {
  const today = "2026-11-29";
  assert.equal(dayLabel("2026-11-29", today), "Dziś");
  assert.equal(dayLabel("2026-11-28", today), "Wczoraj");
  assert.match(dayLabel("2026-11-24", today), /^wt\.?,? 24 lis/, "wtorek 24 listopada 2026");
  assert.doesNotMatch(dayLabel("2026-11-24", today), /2026/);
  assert.match(dayLabel("2025-12-31", today), /31 gru 2025/, "inny rok z rokiem");
});

test("„Wczoraj” liczone na kalendarzu: poprzedni dzień także na granicy miesiąca, roku i zmiany czasu", () => {
  assert.equal(dayLabel("2026-02-28", "2026-03-01"), "Wczoraj");
  assert.equal(dayLabel("2025-12-31", "2026-01-01"), "Wczoraj");
  assert.equal(dayLabel("2026-03-28", "2026-03-29"), "Wczoraj", "dzień zmiany na czas letni ma 23 godziny");
  assert.equal(dayLabel("2026-10-24", "2026-10-25"), "Wczoraj", "dzień zmiany na czas zimowy ma 25 godzin");
});

test("grupowanie: rozmowy z jednego dnia razem, dni w kolejności listy (od najnowszego), etykiety względem „teraz”", () => {
  const now = new Date("2026-11-29T12:00:00Z");
  const items = [
    { id: "a", lastMessageAt: "2026-11-29T10:00:00Z" },
    { id: "b", lastMessageAt: "2026-11-29T07:00:00Z" },
    { id: "c", lastMessageAt: "2026-11-28T15:00:00Z" },
    { id: "d", lastMessageAt: "2026-11-22T09:00:00Z" },
    { id: "e", lastMessageAt: "2026-11-22T08:00:00Z" },
  ];
  const groups = groupByDay(items, now);
  assert.deepEqual(groups.map((group) => [group.key, group.items.map((item) => item.id)]), [
    ["2026-11-29", ["a", "b"]],
    ["2026-11-28", ["c"]],
    ["2026-11-22", ["d", "e"]],
  ]);
  assert.deepEqual(groups.slice(0, 2).map((group) => group.label), ["Dziś", "Wczoraj"]);
  assert.match(groups[2].label, /22 lis/);
});

test("grupowanie: rozmowa tuż po północy w Warszawie trafia do nowego dnia, a lista nieposortowana nie dubluje nagłówków", () => {
  const now = new Date("2026-11-29T12:00:00Z");
  const groups = groupByDay(
    [
      { id: "late", lastMessageAt: "2026-11-28T22:59:00Z" }, // 23:59 w Warszawie, 28.11
      { id: "after-midnight", lastMessageAt: "2026-11-28T23:01:00Z" }, // 00:01, 29.11
      { id: "later-same-day-as-late", lastMessageAt: "2026-11-28T10:00:00Z" },
    ],
    now,
  );
  assert.deepEqual(groups.map((group) => [group.key, group.items.map((item) => item.id)]), [
    ["2026-11-28", ["late", "later-same-day-as-late"]],
    ["2026-11-29", ["after-midnight"]],
  ]);
  assert.deepEqual(groupByDay([], now), []);
});

test("rozmiar węzła: rośnie z liczbą wiadomości od 8 do 16 px i nie wychodzi poza zakres", () => {
  assert.deepEqual([0, 2, 5, 6, 11, 12, 22, 24, 38, 500].map(nodeSize), [8, 8, 8, 10, 10, 12, 14, 16, 16, 16]);
  assert.equal(nodeSize(-3), 8);
});

test("strona: grupy po dniach w liście uporządkowanej, godzina i rozmiar węzła przekazane do wpisu, data tylko w etykiecie dnia", () => {
  const page = read("app/history/page.tsx");
  assert.match(page, /<ol className="timeline" aria-label="Rozmowy według dni">\s*\{groupByDay\(conversations, new Date\(\)\)\.map\(\(group\) => \(/);
  assert.match(page, /<li key=\{group\.key\} className="timeline-day">\s*<h2 className="timeline-day-label">\{group\.label\}<\/h2>\s*<ul className="history-list timeline-items">/);
  assert.match(page, /time=\{timeLabel\(conversation\.lastMessageAt\)\}\s*nodeSize=\{nodeSize\(conversation\.messageCount\)\}/);
  assert.doesNotMatch(page, /function formatDate|toLocaleString/, "daty tylko z modułu osi czasu (jedno miejsce)");
  assert.match(page, /conversation\.running \? "◌ agent pracuje…" : null, conversation\.messageCount > 0 \? formatMessageCount\(conversation\.messageCount\) : null/);
  // Stan błędu i pusta historia zostają jak były.
  assert.match(page, /Nie udało się wczytać historii\. Spróbuj odświeżyć stronę\./);
  assert.match(page, /Zacznij pierwszą rozmowę →/);
});

test("wpis: godzina po lewej, węzeł z rozmiarem w zmiennej CSS, stan „w toku”, a link i menu ⋯ bez zmian", () => {
  const item = read("app/history/history-item.tsx");
  assert.match(item, /<li className="timeline-item" data-running=\{running \? "true" : undefined\} style=\{\{ "--node": `\$\{nodeSize\}px` \} as CSSProperties\}>\s*<span className="history-time">\{time\}<\/span>/);
  assert.match(item, /<Link href=\{`\/\?c=\$\{id\}`\} prefetch=\{false\} className="history-item">/);
  assert.match(item, /\{ label: "Zmień nazwę", onSelect: startRename \}/);
  assert.match(item, /label: "Usuń",\s*onSelect: handleDelete,\s*danger: true,\s*disabled: running,/);
});

test("style: linia i węzły na osi, etykieta dnia w kolorze jonu, godzina szara, węzeł w toku bursztynowy, pulsowanie tylko w bloku ruchu, wąski ekran węższa kolumna", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\.timeline-day \{\s*--tl-gutter: 92px;\s*--tl-line: 74px;\s*position: relative;\s*padding-left: var\(--tl-gutter\);/);
  assert.match(css, /\.timeline-day::before \{[^}]*left: var\(--tl-line\);[^}]*width: 2px;/);
  assert.match(css, /\.timeline-day-label \{[^}]*text-transform: uppercase;[^}]*color: var\(--ion\);/);
  assert.match(css, /\.timeline-item::before \{[^}]*left: calc\(var\(--tl-line\) - var\(--tl-gutter\) - var\(--node, 8px\) \/ 2\);[^}]*width: var\(--node, 8px\);[^}]*border-radius: 50%;/);
  assert.match(css, /\.timeline-item\[data-running="true"\]::before \{\s*background: var\(--solar\);/);
  assert.match(css, /\.history-time \{[^}]*left: calc\(var\(--tl-gutter\) \* -1\);[^}]*color: var\(--muted\);/);
  assert.match(css, /@media \(max-width: 560px\) \{\s*\.timeline-day \{\s*--tl-gutter: 70px;\s*--tl-line: 54px;/);
  const motionAt = css.indexOf("@media (prefers-reduced-motion: no-preference)");
  assert.match(css.slice(motionAt), /\.timeline-item\[data-running="true"\]::before \{\s*animation: node-pulse 1s ease-in-out infinite;/);
  assert.ok(!/\.timeline[^{]*\{[^}]*animation/.test(css.slice(0, motionAt)), "poza blokiem ruchu brak animacji osi");
});
