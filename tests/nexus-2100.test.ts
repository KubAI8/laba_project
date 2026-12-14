// Wizja „NEXUS 2100” (app/nexus.css): warstwa nad wersją B, z animacjami tylko dla osób bez prefers-reduced-motion i z poprawnym kontrastem.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { contrast, cssBlock as block, vars } from "./css-helpers.ts";

const base = read("app/globals.css");
const nexus = read("app/nexus.css");
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const nexusCode = stripComments(nexus);

test("nexus.css jest importowany PO globals.css (jest warstwą nad wersją B, a usunięcie importu przywraca B)", () => {
  const layout = read("app/layout.tsx");
  const globals = layout.indexOf('import "./globals.css";');
  const nexusImport = layout.indexOf('import "./nexus.css";');
  assert.ok(globals >= 0 && nexusImport > globals);
  assert.match(layout, /Czystą wersję B daje gałąź ui-wersja-b/, "uczciwy opis: sam import nie cofa zachowań wizji");
});

test("animacje tylko w bloku prefers-reduced-motion: no-preference, a bez ruchu zostają statyczne wersje (pierścień, węzły, kursor)", () => {
  const withoutMotionBlock = nexusCode.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*\n\}\n?$/, "");
  assert.ok(!/animation\s*:/.test(withoutMotionBlock), "poza blokiem ruchu nie ma żadnej animacji");
  const motion = nexusCode.slice(nexusCode.indexOf("@media (prefers-reduced-motion: no-preference)"));
  assert.equal([...motion.matchAll(/animation:/g)].length, 15, "pierścień, węzeł odpowiedzi, kursor, węzeł śladu, linie konstelacji, nakładka i linie startu, holo-karty, skaner i drżenie logowania, paleta poleceń, aktywny etap importu, węzeł działającej rozmowy na osi czasu, węzeł i krawędź grafu myślenia w toku");
  // Statyczne odpowiedniki są poza blokiem: łuki pierścienia przy pracy agenta, węzeł i kursor odpowiedzi.
  assert.match(withoutMotionBlock, /html\[data-agent="working"\] \.composer::after \{\s*opacity: 1;/);
  assert.match(withoutMotionBlock, /\.msg-ai\[data-live="true"\]::after \{\s*content: "▍";/);
  assert.match(nexusCode, /@property --angle \{\s*syntax: "<angle>";\s*inherits: false;\s*initial-value: 0deg;/);
});

test("nowe warstwy nie psują układu: żadnych transform/filter/perspective na kontenerach, żadnych pseudoelementów na przewijanych panelach", () => {
  for (const selector of [".app", ".app-b", ".workspace", ".stage", ".side"]) {
    const rules = [...nexusCode.matchAll(new RegExp(`(?:^|\\n)${selector.replace(".", "\\.")} \\{([^}]*)\\}`, "g"))].map((match) => match[1]);
    for (const body of rules) assert.ok(!/perspective|transform|filter|will-change|contain:/.test(body), `${selector}: ${body.trim()}`);
  }
  // Pseudoelement wewnątrz przewijanego kontenera przewijałby się z treścią (lekcja z wersji B) — .composer nie przewija się, więc może.
  assert.ok(!/\.chat-box::(before|after)\b/.test(nexusCode), ".chat-box bez ::before/::after");
  assert.ok(!/\.side(?:-left|-right)?::(before|after)\b/.test(nexusCode), ".side bez ::before/::after");
  assert.match(base, /\.composer \{[^}]*position: sticky;/, ".composer jest pozycjonowany, więc może mieć pseudoelement absolutny");
});

test("strumień myśli: odpowiedź agenta bez dymka, z gradientową nitką, węzłem i podpisem; kursor i pulsowanie tylko przy odpowiedzi „na żywo”", () => {
  assert.match(nexusCode, /\.msg-ai \{[^}]*background: transparent;[^}]*border-left: 2px solid transparent;[^}]*border-image: linear-gradient\(180deg, var\(--ion\), var\(--plasma\) 60%, transparent\) 1;/);
  assert.match(nexusCode, /\.msg-ai::before \{[^}]*border-radius: 50%;[^}]*box-shadow: 0 0 12px var\(--ion\)/);
  assert.match(nexusCode, /\.speaker \{[^}]*font-family: var\(--mono\);[^}]*text-transform: uppercase;[^}]*color: #ffffff;/);
  assert.match(nexusCode, /\.msg-ai > \.speaker \{\s*background: linear-gradient\(90deg, #2f4bff, #7a1fe0\);/, "AGENT: stały kolor w obu motywach");
  assert.match(read("app/chat.tsx"), /<strong className="speaker">\{message\.role === "user" \? "User" : "Agent"\}<\/strong>\{" "\}/);
  assert.ok(!read("app/chat.tsx").includes('"Ty: "'), "bez „Ty:”");
  assert.match(nexusCode, /\.msg-ai\[data-live="true"\]::before \{\s*animation: node-pulse/);
});

test("pierścień pola: zamknięty obwód (stały obrys) + dwa jednakowe łuki krążące równo, bez zrywów i bez znikania w miejscu", () => {
  // Stały, pełny obrys na całym obwodzie w spoczynku.
  assert.match(nexusCode, /\.composer::before \{\s*background: color-mix\(in srgb, var\(--ion\) 32%, transparent\);/);
  // Łuki: wzór powtarzany co 180° (dwa identyczne, przeciwległe), szew bez skoku (przezroczysty na obu końcach okresu).
  const arcs = nexusCode.match(/\.composer::after \{\s*background: repeating-conic-gradient\(from var\(--angle\), (transparent 0deg,.*?transparent 180deg)\);/);
  assert.ok(arcs, "repeating-conic-gradient z okresem 180°");
  assert.match(arcs[1], /^transparent 0deg,.*transparent 180deg$/);
  assert.match(nexusCode, /\.composer::after \{[^}]*opacity: 0;[^}]*transition: opacity 0\.5s;/, "wygaszanie zamiast nagłego znikania");
  assert.match(nexusCode, /html\[data-agent="working"\] \.composer::after \{\s*opacity: 1;/);
  // Obrót: jedna stała pętla, w spoczynku wstrzymana (bez skoku kąta do zera i bez kosztu klatek), przy pracy wznawiana.
  assert.match(nexusCode, /\.composer::after \{\s*animation: spin-angle 3s linear infinite paused;/);
  assert.match(nexusCode, /html\[data-agent="working"\] \.composer::after \{\s*animation-play-state: running;/);
  assert.ok(!/@keyframes beam/.test(nexusCode), "stary pasek na górnej krawędzi usunięty");
});

test("dekodowanie: spokojniejsze — dłuższe czoło i wolniejsze odświeżanie glifów", () => {
  const decode = read("lib/decode.ts");
  assert.ok(Number(decode.match(/DECODE_LENGTH = (\d+)/)?.[1]) >= 20);
  assert.ok(Number(decode.match(/DECODE_INTERVAL_MS = (\d+)/)?.[1]) >= 120);
});

test("jasny motyw: jaskrawe kolory (elektryczny błękit, magenta, pomarańcz) zamiast stonowanych, sieć w tle w tych samych kolorach", () => {
  const light = vars(block(nexusCode, ':root[data-theme="light"]'));
  assert.deepEqual([light["--ion"], light["--plasma"], light["--solar"]], ["#2f4bff", "#d4009b", "#ff7a00"]);
  // Paleta sieci w tle (RGB w app/neural-field.tsx) pochodzi z tych samych kolorów co tokeny CSS — nie może się rozjechać po cichu.
  const field = read("app/neural-field.tsx");
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ");
  const tones = (tokens: Record<string, string>) => `{ ion: "${rgb(tokens["--ion"])}", plasma: "${rgb(tokens["--plasma"])}", solar: "${rgb(tokens["--solar"])}" }`;
  assert.ok(field.includes(`light: ${tones(light)}`), "jasna paleta sieci = tokeny jasnego motywu");
  assert.ok(field.includes(`dark: ${tones(vars(block(nexusCode, ":root")))}`), "ciemna paleta sieci = tokeny ciemnego motywu");
  assert.match(field, /return \{ tones, line: tones\.ion, node: tones\.plasma, gain: light \? 0\.85 : 1 \};/);
});

test("pole wpisywania: obie warstwy pierścienia mają maskę wycinającą środek i są nieinteraktywne", () => {
  assert.match(
    nexusCode,
    /\.composer::before,\s*\.composer::after \{[^}]*padding: 2px;[^}]*mask-composite: xor;[^}]*mask: linear-gradient\(#000 0 0\) content-box exclude[^}]*pointer-events: none;/,
  );
});

test("ślad rozumowania i panele HUD: węzły na przerywanej linii, narożniki w tle (nie przewijają się), ostatni krok pracuje w kolorze słońca", () => {
  assert.match(nexusCode, /\.panel-steps \{[^}]*border-left: 1px dashed rgba\(94, 242, 255, 0\.45\)/);
  assert.match(nexusCode, /\.panel-steps li\[data-running="true"\]::before \{\s*background: var\(--solar\)/, "świeci krok, którego narzędzie naprawdę trwa");
  const panel = nexusCode.slice(nexusCode.indexOf("\n.panel {"), nexusCode.indexOf("/* Przyciski:"));
  assert.equal([...panel.matchAll(/linear-gradient\(var\(--ion\), var\(--ion\)\)/g)].length, 8, "osiem linii narożników");
  assert.match(panel, /background-size: 18px 1px, 1px 18px, 18px 1px, 1px 18px, 18px 1px, 1px 18px, 18px 1px, 1px 18px, 100% 100%;/);
  assert.doesNotMatch(panel, /background-attachment: local/, "narożniki nie jadą z przewijaną treścią");
});

test("sigile zamiast emoji: w kodzie interfejsu nie ma kolorowych emoji ani selektora wariantu emoji (U+FE0F)", async () => {
  const { globSync } = await import("node:fs");
  const files = [...globSync("app/**/*.tsx"), ...globSync("lib/*.ts")];
  const colourEmoji = /[\u{1F300}-\u{1FAFF}]|️/u;
  const hits = files.flatMap((file) =>
    read(file)
      .split("\n")
      // Jedyny wyjątek: spinacz przy źródle w triage maili — znak podany wprost w treści zadania.
      .map((line, index) => ({ line: line.trim().replace('aria-hidden="true">📎</span> Źródło:', ""), at: `${file}:${index + 1}` }))
      .filter(({ line }) => !line.startsWith("//") && colourEmoji.test(line))
      .map(({ at }) => at),
  );
  assert.deepEqual(hits, []);
  assert.match(nexusCode, /\.sigil,\s*\.nav-icon,\s*\.tool-chip \{\s*font-variant-emoji: text;/, "system nie podmieni znaku na kolorowe emoji");
  assert.match(read("app/site-nav.tsx"), /⚙︎/, "zębatka w wariancie tekstowym");
});

// ---- kontrast WCAG dla nowej palety (istniejący test sprawdza tylko pierwszy blok :root) ----
const baseDark = vars(block(base, ":root"));
const baseLight = { ...baseDark, ...vars(block(base, ':root[data-theme="light"]')) };
const nexusDark = { ...baseDark, ...vars(block(nexusCode, ":root")) };
// W jasnym motywie wygrywa blok bazowy jasny (wyższa specyficzność) dla wspólnych zmiennych; nexus dokłada tylko --ion/--plasma/--solar i tła pomocnicze.
const nexusLight = { ...nexusDark, ...baseLight, ...vars(block(nexusCode, ':root[data-theme="light"]')) };

const PAIRS: [string, string, string[], number][] = [
  ["tekst na stronie", "--text", ["--bg"], 4.5],
  ["szary tekst na stronie", "--muted", ["--bg"], 4.5],
  ["tekst w panelu", "--text", ["--bg", "--surface"], 4.5],
  ["szary tekst w panelu", "--muted", ["--bg", "--surface"], 4.5],
  ["odpowiedź agenta (strumień myśli)", "--text", ["--bg", "--surface", "--msg-ai-bg"], 4.5],
  ["koszt i meta w mono", "--muted", ["--bg", "--surface", "--msg-ai-bg"], 4.5],
  ["tekst w polu", "--text", ["--bg", "--surface", "--surface-strong"], 4.5],
  ["podpis AGENT i tytuły kolumn (jon)", "--ion", ["--bg", "--surface"], 4.5],
  ["link", "--link", ["--bg", "--surface", "--msg-ai-bg"], 4.5],
  ["etykieta narzędzia", "--text", ["--bg", "--surface", "--msg-ai-bg", "--tool-chip-bg"], 4.5],
  ["tytuł: jon", "--title-1", ["--bg"], 3],
  ["tytuł: plazma", "--title-2", ["--bg"], 3],
  ["tytuł: słońce", "--title-3", ["--bg"], 3],
  ["obrys fokusu", "--focus", ["--bg"], 3],
  ["wiadomość użytkownika 1 (bez zmian)", "--on-accent", ["--bg", "--user-1"], 4.5],
  ["wiadomość użytkownika 2 (bez zmian)", "--on-accent", ["--bg", "--user-2"], 4.5],
  ["meta w dymku użytkownika", "--user-meta", ["--bg", "--user-2"], 4.5],
  ["start: znacznik ● w kolorze jonu", "--ion", ["--bg"], 4.5],
  ["przycisk: błękit", "--on-accent", ["--bg", "--btn-1"], 4.5],
  ["przycisk: plazma", "--on-accent", ["--bg", "--btn-2"], 4.5],
  ["przycisk: głębia", "--on-accent", ["--bg", "--btn-3"], 4.5],
  // Poświata fazy pracy agenta leży pod całą sceną — tekst i szary tekst muszą zostać czytelne na każdej z trzech barw.
  ["tekst na poświacie: myśli", "--text", ["--bg", "--glow-thinking"], 4.5],
  ["tekst na poświacie: narzędzie", "--text", ["--bg", "--glow-tool"], 4.5],
  ["tekst na poświacie: skończył", "--text", ["--bg", "--glow-done"], 4.5],
  ["szary tekst na poświacie: myśli", "--muted", ["--bg", "--glow-thinking"], 4.5],
  ["szary tekst na poświacie: narzędzie", "--muted", ["--bg", "--glow-tool"], 4.5],
  ["szary tekst na poświacie: skończył", "--muted", ["--bg", "--glow-done"], 4.5],
];

test("dok: jeden wiersz z etykietami (pod tytułem, gdy brak miejsca), linki bez podkreślenia i tej samej wysokości co ⚙", () => {
  assert.match(nexusCode, /\n\.header \{\s*flex-wrap: wrap;/, "nagłówek się zawija, dok przechodzi pod tytuł w całości");
  assert.match(nexusCode, /\n\.header-actions \{\s*flex-wrap: nowrap;[^}]*margin-left: auto;/);
  const tablet = nexusCode.match(/@media \(max-width: 900px\) \{([\s\S]*?)\n\}/);
  assert.ok(tablet, "na tablecie dok się zawija, żeby nie wypychać strony w bok");
  assert.match(tablet[1], /\.header-actions \{[^}]*flex-wrap: wrap;[^}]*max-width: 100%;/);
  assert.ok(!/nav-label|display: none/.test(tablet[1]), "etykiety nie znikają na średnich ekranach (tylko na telefonie, reguła z B)");
  assert.match(nexusCode, /\.header-actions a\.btn \{[^}]*min-height: 30px;[^}]*white-space: nowrap;[^}]*text-decoration: none;/);
  assert.match(base, /\.account-menu \.row-menu-button \{[^}]*min-height: 30px;/, "⚙ ma tę samą wysokość");
  assert.match(nexusCode, /\.tabs-bar > \.btn,\s*\.page-actions > \.btn,/, "„Nowa rozmowa” w tym samym kroju co zakładki");
});

test("kompaktowy dok: niski pasek u góry (tytuł i koszt w jednym wierszu), a okno czatu dostaje całą resztę wysokości", () => {
  assert.match(nexusCode, /\n\.app \{\s*padding: 22px 16px 12px;/, "margines nad paskiem");
  assert.match(nexusCode, /\n\.header \{\s*top: 16px;\s*padding: 6px 16px;\s*margin-bottom: 12px;/);
  assert.match(nexusCode, /\.header > div:first-child \{\s*display: flex;\s*flex-wrap: wrap;\s*align-items: baseline;/);
  assert.match(nexusCode, /\.header \.title \{\s*font-size: 1\.45rem;/);
  const box = nexusCode.match(/\n\.chat-box \{\s*height: clamp\((\d+)px, calc\(100vh - (\d+)px\), (\d+)px\);/);
  assert.ok(box, "okno czatu: clamp(min, 100vh - odjęte, max)");
  const [min, taken] = [Number(box[1]), Number(box[2])];
  assert.ok(taken < 430, "odejmujemy mniej niż w wersji B (430 px)");
  assert.ok(min > 280, "minimum większe niż w wersji B (280 px)");
  // Pole wpisywania w jednym wierszu: pole dzieli wiersz z przyciskami (flex-basis 220 px zamiast 100%), a przyciski zawijają się dopiero na wąskiej scenie.
  assert.match(nexusCode, /\.composer \.input \{\s*flex: 1 1 220px;/);
  assert.match(base, /\.composer \.input \{\s*flex-basis: 100%;/, "wersja B: pole w osobnym wierszu (nadpisujemy tylko tu)");
  assert.match(read("app/chat.tsx"), /display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 6, fontSize: 13/, "podpowiedzi obrazów w jednym wierszu");
  assert.ok(taken <= 300, "po zagęszczeniu okno czatu dostaje minimum 130 px więcej niż w wersji B");
  // Kolumny boczne przyklejają się pod niższym dokiem.
  assert.match(nexusCode, /@media \(min-width: 1180px\) \{\s*\.side \{\s*top: 80px;\s*max-height: calc\(100vh - 96px\);/);
});

test("pole wpisywania: jeden mały przycisk „+” z menu (dodaj zdjęcie / wygeneruj obraz) zamiast dwóch przycisków", () => {
  const chat = read("app/chat.tsx");
  const composer = chat.slice(chat.indexOf('<form onSubmit={handleSubmit} className="composer">'), chat.indexOf("</form>"));
  assert.match(composer, /<RowMenu[\s\S]*icon="\+"[\s\S]*up[\s\S]*disabled=\{isBusy\}/);
  assert.ok(composer.includes('label: "Dodaj zdjęcie"') && composer.includes('label: "Wygeneruj obraz"'), "obie opcje w menu");
  assert.ok(!composer.includes('className="btn btn-ghost"'), "dwóch osobnych przycisków już nie ma");
  // Generowanie ma te same warunki co wcześniej (pusty/za długi opis, dodane zdjęcie) i tłumaczy, dlaczego jest wyszarzone.
  assert.match(composer, /disabled: input\.trim\(\) === "" \|\| input\.trim\(\)\.length > MAX_IMAGE_PROMPT_LENGTH \|\| photo !== null/);
  assert.match(composer, /Najpierw wpisz opis obrazu w polu wiadomości/);
  const menu = read("app/row-menu.tsx");
  assert.match(menu, /icon = "⋯",\s*title = "Opcje",\s*up = false,/, "domyślnie jak dotąd (⋯, w dół)");
  assert.match(menu, /row-menu-list\$\{up \? " row-menu-up" : ""\}/);
  assert.match(nexusCode, /\.row-menu-list\.row-menu-up \{\s*top: auto;\s*bottom: 100%;/, "menu rozwija się nad polem");
});

test("krój pisma w całej aplikacji: Space Grotesk na body, JetBrains Mono jako --mono, oba przez next/font z polskimi znakami", () => {
  const layout = read("app/layout.tsx");
  assert.match(layout, /Space_Grotesk\(\{ subsets: \["latin", "latin-ext"\], variable: "--font-nexus"/);
  assert.match(layout, /JetBrains_Mono\(\{ subsets: \["latin", "latin-ext"\], variable: "--font-nexus-mono"/);
  assert.match(layout, /<html lang="pl" className=\{`\$\{sans\.variable\} \$\{mono\.variable\}`\}/);
  assert.match(nexusCode, /\nbody \{\s*font-family: var\(--sans\);/);
  // Przyciski, pola i inne kontrolki dziedziczą krój (font: inherit w bazie), więc jedna deklaracja obejmuje całą aplikację.
  assert.ok([...base.matchAll(/font: inherit;/g)].length >= 3);
});

for (const [name, theme] of [["ciemny", nexusDark], ["jasny", nexusLight]] as const) {
  test(`kontrast WCAG AA nowej palety — motyw ${name}`, () => {
    const failures = PAIRS.map(([label, fg, layers, min]) => ({ label, min, ratio: contrast(theme, fg, layers) }))
      // W jasnym motywie --title-* i --link pochodzą z bloku bazowego jasnego (wyższa specyficzność), co jest już sprawdzone, ale liczymy je tu tak samo.
      .filter(({ ratio, min }) => ratio < min)
      .map(({ label, ratio, min }) => `${label}: ${ratio.toFixed(2)} < ${min}`);
    assert.deepEqual(failures, []);
  });
}

test("jasny motyw nexus: kolory jon/plazma/słońce w bloku data-theme=light i jego lustrze dla „Auto” są identyczne", () => {
  const light = vars(block(nexusCode, ':root[data-theme="light"]'));
  const mediaStart = nexusCode.indexOf("@media (prefers-color-scheme: light)");
  const auto = vars(block(nexusCode, ':root:not([data-theme="dark"])', mediaStart));
  assert.deepEqual(auto, light);
});
