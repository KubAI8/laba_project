// Paleta poleceń (Cmd/Ctrl + K): szukanie, kolejność wyników, wybór klawiaturą, podpięcie w doku i style.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { BASE_ITEMS, MAX_RESULTS, RECENT_CONVERSATIONS, conversationItems, moveIndex, normalize, paletteItems } from "../lib/palette.ts";

const chat = (id: string, title: string, meta = "22 lis, 14:05 · 4 wiadomości") => ({ id, title, running: false, meta });
const labels = (query: string, conversations = [] as ReturnType<typeof chat>[]) => paletteItems(conversations, query).map((item) => item.label);

test("normalizacja: bez polskich znaków i wielkich liter (także „ł”, które nie rozkłada się przy NFD)", () => {
  assert.equal(normalize("Zmień motyw"), "zmien motyw");
  assert.equal(normalize("Łódź, Żółć"), "lodz, zolc");
  assert.equal(normalize("ĄĆĘŁŃÓŚŹŻ"), "acelnoszz");
});

test("polecenia: każde ma unikalny identyfikator, sigil z jednego znaku (nie emoji) i akcję; adresy zgodne z dokiem", () => {
  assert.equal(new Set(BASE_ITEMS.map((item) => item.id)).size, BASE_ITEMS.length);
  for (const item of BASE_ITEMS) assert.equal([...item.sigil].length, 1, item.id);
  assert.ok(!BASE_ITEMS.some((item) => /[\u{1F300}-\u{1FAFF}️]/u.test(item.sigil)), "sigile, nie kolorowe emoji");
  const hrefs = Object.fromEntries(BASE_ITEMS.flatMap((item) => (item.action.kind === "navigate" ? [[item.id, item.action.href]] : [])));
  assert.deepEqual(hrefs, { chat: "/", history: "/history", knowledge: "/upload", profile: "/profile" });
  assert.deepEqual(
    BASE_ITEMS.filter((item) => item.action.kind !== "navigate").map((item) => [item.id, item.action.kind]),
    [["new-conversation", "new-conversation"], ["theme", "theme"], ["motion", "motion"], ["logout", "logout"]],
  );
});

test("rozmowy: tytuł, podpowiedź z daty i adres rozmowy", () => {
  assert.deepEqual(conversationItems([chat("abc", "Wycena godziny")]), [
    { id: "chat-abc", group: "Rozmowy", label: "Wycena godziny", sigil: "◌", hint: "22 lis, 14:05 · 4 wiadomości", action: { kind: "navigate", href: "/?c=abc" } },
  ]);
});

test("puste pole: wszystkie polecenia i tylko kilka ostatnich rozmów", () => {
  const many = Array.from({ length: 12 }, (_, i) => chat(`id-${i}`, `Rozmowa ${i}`));
  const shown = paletteItems(many, "   ");
  assert.equal(shown.length, BASE_ITEMS.length + RECENT_CONVERSATIONS);
  assert.deepEqual(shown.slice(0, BASE_ITEMS.length), BASE_ITEMS);
  assert.deepEqual(shown.slice(BASE_ITEMS.length).map((item) => item.label), ["Rozmowa 0", "Rozmowa 1", "Rozmowa 2", "Rozmowa 3", "Rozmowa 4"]);
});

test("szukanie: początek nazwy ważniejszy niż początek słowa i niż słowo kluczowe, polskie znaki nie przeszkadzają", () => {
  assert.equal(labels("histor")[0], "Historia rozmów");
  assert.equal(labels("zmien")[0], "Zmień motyw");
  assert.equal(labels("motyw")[0], "Zmień motyw", "początek słowa w nazwie");
  assert.equal(labels("wyl")[0], "Wyloguj", "początek nazwy wygrywa z początkiem słowa („wyłącz”)");
  assert.deepEqual(labels("dokumenty"), ["Baza wiedzy"], "słowo kluczowe");
  assert.deepEqual(labels("zamul"), ["Włącz lub wyłącz ruch"], "słowo kluczowe bez polskich znaków");
});

test("szukanie: wszystkie słowa muszą pasować, brak wyników to pusta lista", () => {
  const chats = [chat("1", "Rozmowa o wycenie"), chat("2", "Nowa oferta dla firmy")];
  assert.equal(labels("nowa rozmowa", chats)[0], "Nowa rozmowa");
  assert.ok(!labels("nowa rozmowa", chats).includes("Rozmowa o wycenie"), "brakuje słowa „nowa”");
  assert.deepEqual(labels("xyzzy", chats), []);
});

test("szukanie rozmów po tytule (też po słowie w środku) i limit wyników", () => {
  const chats = [chat("1", "Kosmiczny cennik ziemi"), chat("2", "Wycena godziny"), ...Array.from({ length: 30 }, (_, i) => chat(`m-${i}`, `Mój cennik ${i}`))];
  const found = paletteItems(chats, "cennik");
  assert.equal(found.length, MAX_RESULTS);
  assert.ok(found.every((item) => item.group === "Rozmowy"), "polecenia bez „cennik” nie pasują");
  assert.deepEqual(found.slice(0, 2).map((item) => item.label), ["Kosmiczny cennik ziemi", "Mój cennik 0"], "oba mają słowo w nazwie, więc przy remisie kolejność z listy");
  assert.deepEqual(labels("wycena", chats), ["Wycena godziny"]);
});

test("strzałki: zaznaczenie przeskakuje w kółko, a pusta lista nie wywraca", () => {
  assert.equal(moveIndex(0, 1, 5), 1);
  assert.equal(moveIndex(4, 1, 5), 0, "z ostatniego na pierwszy");
  assert.equal(moveIndex(0, -1, 5), 4, "z pierwszego na ostatni");
  assert.equal(moveIndex(2, -1, 5), 1);
  assert.equal(moveIndex(0, 1, 0), 0);
  assert.equal(moveIndex(3, 1, 1), 0);
});

test("okno: wzorzec combobox + listbox, portal do <body>, skrót Cmd/Ctrl + K, zamykanie Escape i klawiatura w polu", () => {
  const palette = read("app/command-palette.tsx");
  assert.match(palette, /\(event\.metaKey \|\| event\.ctrlKey\) && event\.key\.toLowerCase\(\) === "k"/);
  assert.match(palette, /role="dialog" aria-modal="true" aria-label="Paleta poleceń"/);
  assert.match(palette, /role="combobox"[\s\S]*aria-controls="palette-list"[\s\S]*aria-activedescendant=\{items\.length > 0 \? `palette-option-\$\{current\}` : undefined\}/);
  assert.match(palette, /<ul id="palette-list" className="palette-list" role="listbox"/);
  assert.match(palette, /role="option"\s*aria-selected=\{index === current\}/);
  assert.match(palette, /createPortal\(/);
  assert.match(palette, /document\.body,/);
  assert.match(palette, /event\.key === "Escape"/);
  assert.match(palette, /event\.key === "Tab"/, "fokus zostaje w oknie");
  assert.match(palette, /returnFocus\.current\?\.focus\(\);/, "po zamknięciu fokus wraca tam, skąd przyszedł");
  assert.match(palette, /onMouseDown=\{closePalette\}/, "kliknięcie w tło zamyka");
});

test("okno: akcje korzystają ze wspólnych funkcji (to samo co menu ⚙ i przycisk nowej rozmowy), rozmowy z API tylko po otwarciu", () => {
  const palette = read("app/command-palette.tsx");
  assert.match(palette, /case "navigate":\s*router\.push\(action\.href\);/);
  assert.match(palette, /case "new-conversation":\s*router\.push\(newConversationHref\(\)\);/);
  assert.match(palette, /case "theme":\s*applyTheme\(nextTheme\(readTheme\(\)\)\);/);
  assert.match(palette, /case "motion":\s*applyMotion\(nextMotion\(readMotion\(\)\)\);/);
  assert.match(palette, /case "logout":\s*void logout\(\);/);
  assert.match(palette, /if \(!open\) return;\s*inputRef\.current\?\.focus\(\);[\s\S]*fetch\("\/api\/conversations", \{ signal: controller\.signal \}\)/);
  assert.match(palette, /return \(\) => controller\.abort\(\);/);
  assert.match(read("app/actions.ts"), /fetch\("\/api\/logout", \{ method: "POST" \}\);\s*window\.location\.reload\(\);/);
  assert.match(read("app/new-conversation-button.tsx"), /router\.push\(newConversationHref\(\)\)/);
});

test("dok: przycisk ze skrótem tuż przed menu ⚙, a paleta jest na każdej stronie z dokiem", () => {
  const nav = read("app/site-nav.tsx");
  assert.match(nav, /<CommandPalette \/>\s*<AccountMenu \/>/);
  assert.match(read("app/command-palette.tsx"), /className="btn btn-ghost btn-small palette-trigger"/);
});

test("style: okno nad stroną (pod nakładką startu), zaznaczenie tłem i listwą, a animacja wejścia tylko bez reduced motion", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\.palette-backdrop \{[^}]*position: fixed;[^}]*inset: 0;[^}]*z-index: 90;/);
  const boot = Number(css.match(/\.boot \{[^}]*z-index: (\d+);/)?.[1]);
  assert.ok(boot > 90, "nakładka startu leży nad paletą");
  assert.match(css, /\.palette-item\[aria-selected="true"\] \{[^}]*background: color-mix\(in srgb, var\(--ion\) 16%, transparent\);[^}]*box-shadow: inset 2px 0 0 var\(--ion\);/);
  assert.match(css, /\.palette-label \{[^}]*text-overflow: ellipsis;/);
  assert.match(css, /\.palette-hint \{[^}]*color: var\(--muted\);/);
  const motionAt = css.indexOf("@media (prefers-reduced-motion: no-preference)");
  assert.match(css.slice(motionAt), /\.palette \{\s*animation: palette-in 0\.18s ease both;/);
  assert.ok(!/palette-in 0/.test(css.slice(0, motionAt)), "poza blokiem ruchu brak animacji palety");
});
