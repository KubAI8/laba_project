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
  for (const file of ["app/chat.tsx", "app/history/page.tsx", "app/profile/page.tsx", "app/upload/page.tsx", "app/dashboard/page.tsx"]) {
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

test("głębia: sekcja nie zmienia kolorów motywu (tylko cienie), więc kontrast zostaje jak był", () => {
  const colorTokens = ["--bg:", "--surface:", "--text:", "--muted:", "--border:", "--link:", "--msg-ai-bg:", "--user-1:", "--btn-1:"];
  for (const token of colorTokens) assert.ok(!section.includes(token), `sekcja głębi nie powinna ustawiać ${token}`);
});
