// Nawigacja: wszystkie strony z nagłówkiem używają jednego paska, żeby wyglądał tak samo wszędzie.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("nawigacja: czat, historia, profil i podróże używają wspólnego SiteNav z właściwą podświetloną stroną", () => {
  const pages: [string, string][] = [
    ["app/chat.tsx", '<SiteNav current="chat" />'],
    ["app/history/page.tsx", '<SiteNav current="history" />'],
    ["app/profile/page.tsx", '<SiteNav current="profile" />'],
    ["app/dashboard/page.tsx", "<SiteNav />"],
  ];
  for (const [file, usage] of pages) {
    const source = read(file);
    assert.ok(source.includes(usage), `${file} ma używać ${usage}`);
    assert.ok(!source.includes("Wróć do czatu"), `${file} nie ma własnego linku powrotu — robi to nawigacja`);
  }
});

test("nawigacja: te same przyciski w tej samej kolejności na każdej stronie", () => {
  const nav = read("app/site-nav.tsx");
  const order = ['label: "Czat"', 'label: "Historia"', 'label: "Profil"', "<ThemeToggle />", "Wyloguj"].map((text) => nav.indexOf(text));
  assert.ok(order.every((index) => index >= 0), "wszystkie pozycje są w pasku");
  assert.deepEqual([...order].sort((a, b) => a - b), order, "kolejność: Czat, Historia, Profil, motyw, Wyloguj");
  assert.ok(!nav.includes("Nowa rozmowa"), "„Nowa rozmowa” nie jest w nagłówku — jest przy zakładkach czatu i nad listą historii");
});

test("nowa rozmowa: w rzędzie zakładek czatu zaraz po „Podróż” i nad listą historii, jeden wspólny przycisk", () => {
  const chat = read("app/chat.tsx");
  const tabs = chat.slice(chat.indexOf('<div className="tabs">'));
  assert.ok(tabs.indexOf("Podróż 🧳") < tabs.indexOf("<NewConversationButton"), "przycisk jest obok Podróży, po niej");
  assert.ok(tabs.indexOf("<NewConversationButton") < tabs.indexOf("</div>"), "przycisk jest w rzędzie zakładek");
  assert.ok(read("app/history/page.tsx").includes("<NewConversationButton"), "historia też ma przycisk");
});

test("nawigacja: strony nie definiują własnych przycisków wylogowania ani nowej rozmowy", () => {
  for (const file of ["app/chat.tsx", "app/history/page.tsx", "app/profile/page.tsx", "app/dashboard/page.tsx"]) {
    const source = read(file);
    assert.ok(!source.includes('title="Wyloguj"'), `${file}: wylogowanie jest tylko w SiteNav`);
    assert.ok(!source.includes("handleNewConversation"), `${file}: nowa rozmowa jest tylko w NewConversationButton`);
  }
});
