// Rolka /rolka: 15 s animacji z treści strony powitalnej — dostęp, czas, treść, ruch tylko transform/opacity, adres ze zmiennej.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { CLOSING, FEATURES, HERO, PROBLEM, SIGNUP_HREF } from "../lib/landing.ts";
import { FEATURE_SIGILS, REEL_SCENES, REEL_SECONDS, SCENE_OUT, seconds, siteLabel, slideTimes } from "../lib/reel.ts";

test("dostęp: bez logowania przechodzi tylko dokładnie „/rolka”, reszta zasad bez zmian", () => {
  const proxy = read("lib/auth/proxy.ts");
  assert.match(proxy, /const isReel = path === "\/rolka";/);
  assert.doesNotMatch(proxy, /isReel = [^;]*startsWith/, "żadnych prefiksów");
  assert.match(proxy, /if \(!signedIn && !isApi && !isLogin && !isAuthFlow && !isLanding && !isReel && !isBrandFile\)/);
  assert.match(proxy, /const isLanding = path === "\/";/, "strona powitalna nadal tylko „/”");
});

test("rolka nie czyta bazy, nie woła modelu i nie sprawdza sesji; nie ma do niej linku w menu", () => {
  for (const file of ["app/rolka/page.tsx", "app/rolka/reel-player.tsx", "lib/reel.ts"]) {
    assert.doesNotMatch(read(file), /supabase|getUser|getUserDb|from "ai"|openrouter|fetch\(/i, file);
  }
  assert.doesNotMatch(read("app/site-nav.tsx"), /\/rolka/);
  assert.doesNotMatch(read("lib/landing.ts"), /href[^\n]*\/rolka|"\/rolka"/, "strona powitalna nie linkuje do rolki");
  assert.match(read("app/rolka/page.tsx"), /robots: \{ index: false, follow: false \}/);
});

test("czas: sceny 0–3, 3–10, 10–15 s następują bezpośrednio po sobie i kończą się dokładnie po 15 s", () => {
  assert.equal(REEL_SECONDS, 15);
  const { problem, features, final } = REEL_SCENES;
  assert.deepEqual([problem.start, problem.end], [0, 3]);
  assert.deepEqual([features.start, features.end], [3, 10]);
  assert.deepEqual([final.start, final.end], [10, 15]);
  // Trzy funkcje to trzy slajdy jeden po drugim, bez przerw i dziur, razem dokładnie scena funkcji (3–10 s).
  const slides = slideTimes(FEATURES.length);
  assert.equal(slides.length, 3);
  assert.equal(slides[0].start, features.start);
  assert.equal(slides[2].end, features.end);
  slides.forEach((slide, index) => {
    assert.ok(Math.abs(slide.end - slide.start - 7 / 3) < 1e-9, "równe długości");
    if (index > 0) assert.equal(slide.start, slides[index - 1].end);
  });
  assert.ok(SCENE_OUT > 0 && SCENE_OUT <= 0.3, "krótkie wyjście, następna scena wchodzi od razu");
  assert.equal(seconds(3 + 7 / 3), "5.333s");
  assert.equal(FEATURES.length, 3);
  for (const feature of FEATURES) assert.ok(FEATURE_SIGILS[feature.id], feature.id);
});

test("treść pochodzi ze strony powitalnej: problem, trzy funkcje, nazwa, hasło i zaproszenie", () => {
  const page = read("app/rolka/page.tsx");
  assert.match(page, /PROBLEM\.title\.split\(" "\)/, "zdanie wchodzi słowo po słowie");
  assert.match(page, /FEATURES\.map/);
  assert.match(page, /\{feature\.title\}/);
  assert.match(page, /\{CTA_LABEL\}/, "przycisk jak na stronie powitalnej");
  assert.match(page, /\{feature\.short\}/);
  assert.match(page, /\{PRODUCT_NAME\}/);
  assert.match(page, /\{HERO\.titleStart\}/);
  assert.match(page, /\{HERO\.titleAccent\}/);
  assert.match(page, /\{CLOSING\.text\}/);
  assert.equal(page.match(/<h1\b/g)?.length, 1);
  const text = [PROBLEM.title, ...FEATURES.flatMap((feature) => [feature.title, feature.short]), HERO.titleStart, HERO.titleAccent, CLOSING.text].join("\n");
  assert.doesNotMatch(text, /!/, "bez wykrzykników");
});

test("adres z NEXT_PUBLIC_SITE_URL: sam host; brak albo śmieci = tylko nazwa", () => {
  assert.match(read("app/rolka/page.tsx"), /siteLabel\(process\.env\.NEXT_PUBLIC_SITE_URL\)/);
  assert.match(read("app/rolka/page.tsx"), /\{address && \(/, "bez adresu nie ma nawet pustej linii");
  assert.equal(siteLabel("https://agent.example.app/"), "agent.example.app");
  assert.equal(siteLabel("agent.example.app"), "agent.example.app");
  assert.equal(siteLabel("http://localhost:3000"), "localhost:3000");
  assert.equal(siteLabel("https://example.app/agent/"), "example.app/agent");
  for (const value of [undefined, "", "   ", "http://"]) assert.equal(siteLabel(value), null, String(value));
});

test("wygląd: pionowy ekran 9:16 dopasowany do okna, bez własnych kolorów, jedna rodzina stylów z aplikacją", () => {
  const css = read("app/rolka/reel.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /aspect-ratio: 9 \/ 16;/);
  assert.match(css, /width: min\(100vw, calc\(\(100svh - 2\.6rem\) \* 9 \/ 16\)\);/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(/i, "tylko zmienne aplikacji");
  for (const token of ["--text", "--muted", "--solar", "--bg", "--title-1", "--surface-strong"]) assert.ok(css.includes(`var(${token})`), token);
  const page = read("app/rolka/page.tsx");
  assert.match(page, /className="title reel-name reel-item"/, "ten sam znak co w aplikacji");
  assert.match(page, /className="answer-category reel-item"/, "elementy czatu w ilustracjach");
  assert.doesNotMatch(css, /shimmer/, "gradient znaku nie faluje: znak tylko wchodzi (opacity, transform)");
});

test("ruch: tylko transform i opacity, gra zawsze (także przy „Ogranicz ruch” i wyłączonym „Ruch”), mimo globalnych reguł z !important", () => {
  const css = read("app/rolka/reel.css").replace(/\/\*[\s\S]*?\*\//g, "");
  // Globalne reguły wyłączające animacje: `*` (specyficzność 0) oraz `html[data-motion="off"] *` (0,1,1) — rolka musi je przebić.
  assert.match(read("app/globals.css"), /prefers-reduced-motion: reduce\) \{\s*\*,[\s\S]*?animation: none !important;/);
  assert.match(read("app/nexus.css"), /html\[data-motion="off"\] \*,/);
  for (const rule of css.match(/[^{}]+\{[^{}]*animation:[^{}]*\}/g) ?? []) {
    assert.match(rule, /^\s*(html \.reel [.\w: -]+,?\s*)+\{/, `selektor wyższy niż html[data-motion="off"] *: ${rule.trim().slice(0, 50)}`);
    assert.match(rule, /animation:[^;]*!important;/, `animacja z !important: ${rule.trim().slice(0, 50)}`);
  }
  assert.doesNotMatch(css, /prefers-reduced-motion|data-motion/, "rolka nie zależy od tych ustawień");
  assert.doesNotMatch(css, /display: none/, "żadna plansza nie jest ukryta na stałe");
  assert.doesNotMatch(css, /!important\s*,/, "!important stoi na końcu deklaracji, nie w środku listy animacji");
  for (const transition of css.match(/transition:[^;]+;/g) ?? []) assert.fail(`rolka nie używa transition: ${transition}`);
  for (const frames of css.match(/@keyframes [\w-]+ \{[\s\S]*?\n\}/g) ?? []) {
    // Wyjątek: reel-show przełącza tylko widoczność przycisku (nie jest ruchem), żeby przed pojawieniem się nie dało go kliknąć.
    const allowed = frames.startsWith("@keyframes reel-show") ? ["visibility:"] : ["opacity:", "transform:"];
    for (const property of frames.match(/([a-z-]+):/g) ?? []) assert.ok(allowed.includes(property), `${property} w ${frames.slice(0, 24)}`);
  }
  assert.match(css, /reel-scene-in 0\.25s var\(--reel-ease\) var\(--start\) both,/, "szybkie wejście sceny o czasie z lib/reel.ts");
  assert.match(css, /reel-scene-out 0\.2s ease-in var\(--out\) forwards !important/, "szybkie wyjście, żeby następna scena wchodziła od razu");
  assert.match(css, /animation: reel-in 0\.3s var\(--reel-ease\) calc\(var\(--base\) \+ var\(--k, 0\) \* 0\.13s\) both !important;/, "elementy wchodzą po kolei, co 0,13 s");
  assert.match(css, /reel-pulse 0\.7s ease-in-out[^;]*infinite alternate !important/, "przycisk pulsuje");
  assert.match(css, /animation: reel-progress var\(--total\) linear both !important;/, "pasek postępu trwa całe 15 s");
});

test("odtwarzanie od początku: kliknięcie (przycisk) i klawisz R, pierwsze odtworzenie samo", () => {
  const player = read("app/rolka/reel-player.tsx");
  assert.match(player, /key=\{run\}/, "nowy klucz montuje scenę od nowa");
  assert.match(player, /event\.key\.toLowerCase\(\) !== "r"/);
  assert.match(player, /event\.metaKey \|\| event\.ctrlKey \|\| event\.altKey/, "Cmd+R (odśwież) nie jest przechwytywane");
  assert.match(player, /<button type="button" className="reel-replay" onClick=\{replay\}>/);
  assert.match(player, /closest\("a"\)\) replay\(\)/, "kliknięcie linku nie odtwarza od nowa");
  // „Zacznij za darmo” to prawdziwy link do rejestracji (tak samo jak na stronie powitalnej) i leży nad przyciskiem odtwarzania.
  assert.match(read("app/rolka/page.tsx"), /<a className="btn reel-pill reel-item" href=\{SIGNUP_HREF\}/);
  assert.equal(SIGNUP_HREF, "/login?konto=nowe");
  assert.match(read("app/rolka/reel.css"), /\.reel-frame \{\s*position: relative;\s*z-index: 1;/);
  // Do chwili pojawienia się przycisk jest ukryty (nieklikalny, poza kolejnością Tab).
  assert.match(read("app/rolka/reel.css"), /reel-show 0\.01s linear calc\(var\(--base\) \+ var\(--k, 0\) \* 0\.13s \+ 0\.1s\) both/);
  assert.match(read("app/rolka/reel.css"), /@keyframes reel-show \{\s*from \{\s*visibility: hidden;\s*\}\s*to \{\s*visibility: visible;/);
  assert.doesNotMatch(player, /useEffect\([^)]*setRun\(/, "bez automatycznego restartu w pętli");
});
