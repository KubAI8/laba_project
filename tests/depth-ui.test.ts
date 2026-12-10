// Wygląd „3D z głębią”: cienie, fazowanie krawędzi i ruch przycisków są w CSS, w obu motywach, bez ruchu dla osób, które go nie chcą.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const section = css.slice(css.indexOf("/* ---------- głębia 3D ----------"));

test("głębia: zmienne wysokości i krawędzi są zdefiniowane, a motyw jasny i „auto” mają własne wartości cieni", () => {
  for (const name of ["--elev-1", "--elev-2", "--elev-3", "--bevel", "--sink", "--elev-rgb", "--hi", "--hi-soft", "--key-edge"]) {
    assert.match(section, new RegExp(`${name}:`), `brak ${name}`);
  }
  assert.match(section, /:root\[data-theme="light"\] \{[^}]*--elev-rgb: 52, 30, 120;/);
  assert.match(section, /@media \(prefers-color-scheme: light\) \{\s*:root:not\(\[data-theme="dark"\]\) \{[^}]*--elev-rgb: 52, 30, 120;/);
});

test("głębia: panele, dymki, przyciski i chipy są wypukłe, pola tekstowe i cytaty wciśnięte", () => {
  assert.match(section, /\.panel \{[^}]*box-shadow: var\(--bevel\), var\(--elev-3\)/);
  assert.match(section, /\.msg-ai \{[^}]*var\(--elev-2\)/);
  assert.match(section, /\.msg-user \{[^}]*var\(--elev-2\)/);
  assert.match(section, /\.chip,\s*\.tool-chip \{[^}]*var\(--elev-1\)/);
  assert.match(section, /\.input \{\s*box-shadow: var\(--sink\)/);
  assert.match(section, /\.kb-fragment \{\s*box-shadow: var\(--sink\)/);
});

test("głębia: przycisk unosi się po najechaniu i opada po naciśnięciu jak klawisz", () => {
  assert.match(section, /\.btn:hover:not\(:disabled\) \{\s*transform: translateY\(-2px\)/);
  assert.match(section, /\.btn:active:not\(:disabled\) \{\s*transform: translateY\(3px\);\s*box-shadow: var\(--sink\)/);
  assert.match(section, /\.tabs \.btn:disabled \{\s*transform: translateY\(2px\);\s*box-shadow: var\(--sink\)/, "aktywna zakładka jest wciśnięta");
});

test("głębia: animacja pojawiania się dymków działa tylko bez prefers-reduced-motion: reduce", () => {
  assert.match(section, /@media \(prefers-reduced-motion: no-preference\) \{\s*\.msg \{[^}]*animation: rise/);
  const animated = [...section.matchAll(/animation:\s*rise/g)].length;
  assert.equal(animated, 1, "animacja `rise` użyta tylko w bloku z zabezpieczeniem");
});

const stage = css.slice(css.indexOf("/* ---------- scena z pływającym dokiem ----------"));

test("scena: dok (nagłówek) jest przypięty, szklany i najwyżej w skali cieni, wspólny dla wszystkich stron", () => {
  assert.match(stage, /\.header \{[^}]*position: sticky;[^}]*top: 14px;[^}]*z-index: 30;/);
  assert.match(stage, /\.header \{[^}]*backdrop-filter: blur\(18px\)[^}]*box-shadow: var\(--bevel\), var\(--elev-3\)/);
  // Każda strona z nagłówkiem używa tego samego bloku `.header` z SiteNav, więc dok wygląda tak samo wszędzie.
  for (const file of ["app/chat.tsx", "app/history/page.tsx", "app/profile/page.tsx", "app/upload/page.tsx", "app/dashboard/page.tsx", "app/email-triage/page.tsx", "app/misje/page.tsx", "app/briefings/page.tsx"]) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    assert.match(source, /className="header"/, `${file} używa wspólnego nagłówka`);
  }
});

test("scena: szersza kolumna, pasek pisania pływa przy dolnej krawędzi, zakładki to wklęsły tor", () => {
  assert.match(stage, /\.app \{\s*max-width: 920px;/);
  assert.match(stage, /\.composer \{[^}]*position: sticky;[^}]*bottom: 14px;[^}]*z-index: 25;/);
  assert.match(stage, /\.composer \{[^}]*backdrop-filter: blur\(18px\)[^}]*var\(--elev-3\)/);
  assert.match(stage, /\.tabs \{[^}]*box-shadow: var\(--sink\)/);
  assert.match(stage, /\.chat-box \{\s*height: clamp\(/);
});

test("scena: na wąskim ekranie dok i pasek są ciaśniejsze, a zakładki zajmują całą szerokość", () => {
  assert.match(stage, /@media \(max-width: 560px\) \{[\s\S]*\.header \{[^}]*top: 8px;[\s\S]*\.composer \{[^}]*bottom: 8px;[\s\S]*\.tabs \{\s*display: flex;/);
});

test("panel rozmowy: suwak stylowany (WebKit) z osobną regułą dla Firefoksa, a przewijana treść nie jest niczym zasłaniana", () => {
  assert.match(stage, /\.chat-box::-webkit-scrollbar \{\s*width: 14px;/);
  assert.match(stage, /\.chat-box::-webkit-scrollbar-track \{[^}]*var\(--sink\)/);
  assert.match(stage, /\.chat-box::-webkit-scrollbar-thumb \{[^}]*linear-gradient\(180deg, var\(--btn-1\), var\(--btn-2\)\)/);
  // `scrollbar-color` w Chrome wyłącza pseudoelementy WebKit, więc wolno go użyć tylko w bloku dla Firefoksa.
  const outsideSupports = stage.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@supports \(-moz-appearance: none\) \{[\s\S]*?\n\}\n/, "");
  assert.ok(!/scrollbar-color|scrollbar-width/.test(outsideSupports), "scrollbar-color i scrollbar-width tylko w @supports Firefoksa");
  // Przyklejone cienie na krawędziach (::before/::after jako elementy listy z ujemnym marginesem) zasłaniały ostatnią linię odpowiedzi.
  assert.ok(!/\.chat-box::(before|after)/.test(css.replace(/\/\*[\s\S]*?\*\//g, "")), "panel rozmowy bez pseudoelementów ::before i ::after");
});

test("karty list: wiersze historii, profilu i bazy wiedzy są wypukłe, a wybór sposobu dzielenia to przyciski-karty z wciśniętym zaznaczeniem", () => {
  const cards = css.slice(css.indexOf("/* ---------- karty list i przełączniki"));
  assert.match(cards, /\.profile-item,\s*\.history-item,\s*\.upload-doc \{[^}]*box-shadow: var\(--bevel\), var\(--elev-1\)/);
  assert.match(cards, /\.history-item:hover,\s*\.upload-doc:hover \{\s*transform: translateY\(-1px\)/);
  assert.match(cards, /\.upload-doc \{[^}]*padding: 12px 16px;[^}]*border: 1px solid var\(--border\)/);
  assert.match(cards, /\.panel \+ \.panel \{\s*margin-top: 18px;/);
  assert.match(cards, /\.upload-radio \{[^}]*box-shadow: var\(--bevel\), var\(--elev-1\)[^}]*cursor: pointer/);
  assert.match(cards, /\.upload-radio:has\(input:checked\) \{[^}]*box-shadow: var\(--sink\)/);
  assert.match(cards, /\.upload-radio:has\(input:focus-visible\) \{\s*outline: 2px solid var\(--focus\)/, "fokus klawiatury jest widoczny");
  // Dokumenty na liście używają klas z kartami (tytuł, data i liczba fragmentów w .profile-text).
  const form = readFileSync(new URL("../app/upload/upload-form.tsx", import.meta.url), "utf8");
  assert.match(form, /className="upload-doc"/);
  assert.match(form, /className="upload-radio"/);
});

test("nakładka obrazu (position: fixed) wewnątrz <main class=\"app\"> pokrywa całe okno: `.app` i jego rodzice nie tworzą bloku zawierającego", () => {
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const selector of [".app", ".app-b", ".workspace", ".stage"]) {
    const rules = [...noComments.matchAll(new RegExp(`(?:^|\\n)${selector.replace(".", "\\.")} \\{([^}]*)\\}`, "g"))].map((match) => match[1]);
    for (const body of rules) assert.ok(!/perspective|transform|filter|will-change|contain:/.test(body), `${selector} nie może mieć: ${body.trim()}`);
  }
  const lightbox = readFileSync(new URL("../app/image-lightbox.tsx", import.meta.url), "utf8");
  assert.match(lightbox, /position: "fixed"/, "nakładka jest fixed — dlatego powyższe ma znaczenie");
});

test("logowanie: pływająca karta ze szkła z poświatą, wynurzaniem tylko bez prefers-reduced-motion i dalej z przełącznikiem motywu", () => {
  const login = css.slice(css.indexOf("/* ---------- logowanie: pływająca karta ----------"));
  assert.match(login, /\.login \{[^}]*isolation: isolate;[^}]*backdrop-filter: blur\(18px\)[^}]*box-shadow: var\(--bevel\), var\(--elev-3\)/);
  assert.match(login, /\.login::before \{[^}]*z-index: -1;[^}]*filter: blur\(22px\)/, "poświata leży pod kartą");
  assert.match(login, /\.login \.btn:disabled \{\s*opacity: 0\.62;/);
  assert.match(login, /@media \(prefers-reduced-motion: no-preference\) \{\s*\.login \{[^}]*animation: login-in/);
  assert.equal([...login.matchAll(/animation:\s*login-in/g)].length, 1, "animacja logowania tylko w bloku z zabezpieczeniem");
  const component = readFileSync(new URL("../app/login/login-form.tsx", import.meta.url), "utf8");
  assert.match(component, /<main className="login">/);
  // Przełącznik motywu (i ruchu) siedzi w kółku ustawień AccountMenu, tym samym co na innych stronach, tylko bez „Wyloguj”.
  assert.match(component, /<AccountMenu withLogout=\{false\} \/>/);
});

test("logowanie: podgląd hasła to klasyczna ikona oka (SVG), a nie emoji, z etykietą i stanem dla czytników ekranu", () => {
  const component = readFileSync(new URL("../app/login/login-form.tsx", import.meta.url), "utf8");
  assert.ok(!component.includes("👁") && !component.includes("🙈"), "bez emoji");
  assert.match(component, /className="password-toggle"/);
  assert.match(component, /aria-label=\{showPassword \? "Ukryj hasło" : "Pokaż hasło"\}/);
  assert.match(component, /aria-pressed=\{showPassword\}/);
  assert.match(component, /<svg[\s\S]*stroke="currentColor"[\s\S]*<circle cx="12" cy="12" r="3" \/>/, "oko z źrenicą");
  assert.match(component, /<line x1="1" y1="1" x2="23" y2="23" \/>/, "przekreślenie, gdy hasło jest widoczne");
  assert.match(css, /\.password-toggle \{[^}]*position: absolute;[^}]*color: var\(--muted\)/);
  assert.match(css, /\.password-toggle:focus-visible \{\s*outline: 2px solid var\(--focus\)/, "fokus z klawiatury jest widoczny");
});

test("jasny motyw: podświetlenie krawędzi łagodniejsze (35%), żeby panele były szklane, a nie białe", () => {
  assert.match(section, /:root\[data-theme="light"\] \{[^}]*--hi-soft: 0\.35;/);
  assert.match(section, /@media \(prefers-color-scheme: light\) \{\s*:root:not\(\[data-theme="dark"\]\) \{[^}]*--hi-soft: 0\.35;/);
});

test("głębia: sekcja nie zmienia kolorów motywu (tylko cienie), więc kontrast zostaje jak był", () => {
  const colorTokens = ["--bg:", "--surface:", "--text:", "--muted:", "--border:", "--link:", "--msg-ai-bg:", "--user-1:", "--btn-1:"];
  for (const token of colorTokens) assert.ok(!section.includes(token), `sekcja głębi nie powinna ustawiać ${token}`);
});
