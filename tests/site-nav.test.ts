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
    ["app/email-triage/page.tsx", '<SiteNav current="triage" />'],
    ["app/misje/page.tsx", '<SiteNav current="misje" />'],
    ["app/briefings/page.tsx", '<SiteNav current="briefings" />'],
  ];
  for (const [file, usage] of pages) {
    const source = read(file);
    assert.ok(source.includes(usage), `${file} ma używać ${usage}`);
    assert.ok(!source.includes("Wróć do czatu"), `${file} nie ma własnego linku powrotu — robi to nawigacja`);
  }
});

test("nawigacja: dok ma tylko strony w stałej kolejności, a motyw i wylogowanie są w menu konta", () => {
  const nav = read("app/site-nav.tsx");
  const order = ['label: "Czat"', 'label: "Historia"', 'label: "Baza wiedzy"', "<ThemeToggle />", "Wyloguj"].map((text) => nav.indexOf(text));
  assert.ok(order.every((index) => index >= 0), "wszystkie pozycje są w pasku");
  assert.deepEqual([...order].sort((a, b) => a - b), order, "kolejność: Czat, Historia, Baza wiedzy, a dalej motyw i wylogowanie w menu konta");
  assert.ok(!nav.includes('label: "Profil"'), "profil nie jest zwykłą pozycją doku — prowadzi do niego chip z avatarem i imieniem");
  const links = nav.slice(nav.indexOf("export default function SiteNav"));
  const chip = links.indexOf('<ProfileChip active={current === "profile"} />');
  assert.ok(links.indexOf("LINKS.map") < chip && chip < links.indexOf("<AccountMenu />"), "strony, potem chip profilu, a menu konta na końcu doku");
  assert.match(nav, /function ProfileChip[\s\S]*?href="\/profile"[\s\S]*?aria-current=\{active \? "page" : undefined\}/, "chip prowadzi do profilu i świeci jak bieżąca strona");
  // Motyw i wylogowanie nie są linkami w doku — siedzą w menu „⚙” (komponent AccountMenu).
  const account = nav.slice(nav.indexOf("function AccountMenu("), nav.indexOf("export default function SiteNav"));
  assert.ok(account.includes("<ThemeToggle />") && account.includes('title="Wyloguj"'), "AccountMenu zawiera motyw i wylogowanie");
  const dock = nav.slice(nav.indexOf("export default function SiteNav"));
  assert.ok(!dock.includes("<ThemeToggle />") && !dock.includes("Wyloguj"), "dok sam nie renderuje motywu ani wylogowania");
  assert.match(account, /aria-label="Konto i ustawienia"[\s\S]*⚙\uFE0E/, "tekstowy wariant znaku (U+FE0E), monochromatyczny jak reszta sigili");
  const css = read("app/globals.css");
  assert.match(css, /\.account-menu \.row-menu-button \{\s*font-size: 1\.15rem;[^}]*min-height: 30px;/, "ikona menu konta nie jest mniejsza od ikon linków");
  assert.ok(!nav.includes("Nowa rozmowa"), "„Nowa rozmowa” nie jest w nagłówku — jest przy trybach czatu i nad listą historii");
});

test("dwa poziomy: dok to strony, a tryby czatu to osobny segment z „Nową rozmową” jako akcją obok (bez duplikatu „Czat”)", () => {
  const chat = read("app/chat.tsx");
  const bar = chat.slice(chat.indexOf('<div className="tabs-bar">'));
  assert.ok(bar.includes('<div className="tabs" role="group" aria-label="Tryb pracy">'), "tryby są w segmencie");
  const modes = ["</span> Rozmowa", "</span> Analiza wiadomości", "</span> Podróż"].map((text) => bar.indexOf(text));
  assert.ok(modes.every((i) => i >= 0) && [...modes].sort((a, b) => a - b).join() === modes.join(), "kolejność trybów: Rozmowa, Analiza wiadomości, Podróż");
  const segmentEnd = bar.indexOf("</div>", modes[2]);
  assert.ok(bar.indexOf("<NewConversationButton") > segmentEnd, "„Nowa rozmowa” jest akcją poza segmentem trybów, zaraz po nim");
  assert.ok(!chat.includes("Czat 💬"), "tryb nazywa się „Rozmowa” — „Czat” zostaje nazwą strony w doku");
  assert.ok(read("app/site-nav.tsx").includes('label: "Czat"'), "dok ma „Czat”");
  assert.ok(read("app/history/page.tsx").includes("<NewConversationButton"), "historia też ma przycisk");
});

test("nawigacja: strony nie definiują własnych przycisków wylogowania ani nowej rozmowy", () => {
  for (const file of ["app/chat.tsx", "app/history/page.tsx", "app/profile/page.tsx", "app/dashboard/page.tsx"]) {
    const source = read(file);
    assert.ok(!source.includes('title="Wyloguj"'), `${file}: wylogowanie jest tylko w SiteNav`);
    assert.ok(!source.includes("handleNewConversation"), `${file}: nowa rozmowa jest tylko w NewConversationButton`);
  }
});

test("telefon: pasek nawigacji zawija się, żeby nie rozpychać strony", () => {
  assert.match(read("app/nexus.css"), /@media \(max-width: 560px\) \{\s*\.header-actions \{\s*flex-wrap: wrap;[^}]*width: 100%;/);
});
