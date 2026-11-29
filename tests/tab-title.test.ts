// Tytuł karty ze stanem agenta: format, przywracanie i przytrzymanie „gotowe” w karcie w tle (na atrapie document).
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { withStatus } from "../lib/tab-title.ts";

type Listener = () => void;
function fakeDocument(title: string, hidden: boolean) {
  const listeners = new Set<Listener>();
  const doc = {
    title,
    hidden,
    addEventListener: (_event: string, listener: Listener) => listeners.add(listener),
    removeEventListener: (_event: string, listener: Listener) => listeners.delete(listener),
    listeners,
    // Przełączenie widoczności karty: zmienia hidden i woła nasłuchujących (jak „visibilitychange”).
    setHidden(value: boolean) {
      doc.hidden = value;
      for (const listener of [...listeners]) listener();
    },
  };
  return doc;
}

let instance = 0;
// Każdy test dostaje świeży moduł (z czystym zapamiętanym tytułem bazowym) i świeżą atrapę document.
async function load(title: string, hidden = false) {
  const doc = fakeDocument(title, hidden);
  (globalThis as { document?: unknown }).document = doc;
  const url = new URL("../app/tab-title.ts", import.meta.url);
  url.searchParams.set("instance", String(++instance));
  return { doc, tab: (await import(url.href)) as typeof import("../app/tab-title.ts") };
}

test("format: stan z przodu, bez stanu sam tytuł bazowy", () => {
  assert.equal(withStatus("Studio Nova · Agent", "◉ 00:07 · KROK 2"), "◉ 00:07 · KROK 2 · Studio Nova · Agent");
  assert.equal(withStatus("Studio Nova · Agent", "✓ 7,2 s"), "✓ 7,2 s · Studio Nova · Agent");
  assert.equal(withStatus("Studio Nova · Agent", null), "Studio Nova · Agent");
});

test("stan w tytule: kolejne stany nie dopisują się jeden do drugiego, a null przywraca oryginał", async () => {
  const { doc, tab } = await load("Studio Nova · Agent");
  tab.setTabStatus("◉ 00:01");
  tab.setTabStatus("◉ 00:02 · KROK 1");
  assert.equal(doc.title, "◉ 00:02 · KROK 1 · Studio Nova · Agent");
  tab.setTabStatus(null);
  assert.equal(doc.title, "Studio Nova · Agent");
});

test("bez dokumentu (render po stronie serwera) nic się nie dzieje i nie ma błędu", async () => {
  delete (globalThis as { document?: unknown }).document;
  const url = new URL("../app/tab-title.ts", import.meta.url);
  url.searchParams.set("instance", String(++instance));
  const tab = (await import(url.href)) as typeof import("../app/tab-title.ts");
  assert.doesNotThrow(() => tab.setTabStatus("◉ 00:01"));
});

test("karta w tle: „gotowe” zostaje w tytule do powrotu na kartę, a potem wraca zwykły tytuł i nasłuch znika", async () => {
  const { doc, tab } = await load("Studio Nova · Agent", true);
  tab.holdTabStatusUntilVisible("✓ 7,2 s");
  assert.equal(doc.title, "✓ 7,2 s · Studio Nova · Agent");
  assert.equal(doc.listeners.size, 1);
  doc.setHidden(true); // nadal w tle (np. inne zdarzenie widoczności)
  assert.equal(doc.title, "✓ 7,2 s · Studio Nova · Agent");
  doc.setHidden(false); // użytkownik wraca na kartę
  assert.equal(doc.title, "Studio Nova · Agent");
  assert.equal(doc.listeners.size, 0, "nasłuch zdjęty po powrocie");
});

test("karta widoczna: nic nie jest przytrzymywane (pigułka przywraca tytuł sama)", async () => {
  const { doc, tab } = await load("Studio Nova · Agent", false);
  tab.holdTabStatusUntilVisible("✓ 7,2 s");
  assert.equal(doc.listeners.size, 0);
});

test("pigułka: tytuł karty z tego samego tekstu co pigułka; po zakończeniu w tle zostaje, w widocznej karcie znika z pigułką", () => {
  const pill = read("app/phase-pill.tsx");
  assert.match(pill, /useEffect\(\(\) => \{\s*setTabStatus\(label\);\s*\}, \[label\]\);/);
  assert.match(pill, /if \(lastPhase === "done" && document\.hidden\) holdTabStatusUntilVisible\(lastLabel\);\s*else setTabStatus\(null\);/);
  assert.match(pill, /latest\.current = \{ phase, label \};/);
});
