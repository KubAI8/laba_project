// Skaner dostępu na logowaniu: stany z prawdziwych odpowiedzi serwera, podpięcie w formularzu i style (animacje tylko bez reduced motion).
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { ACCESS_GLYPHS, ACCESS_LABELS, GRANTED_MS, SHAKE_MS, accessFor } from "../lib/access-status.ts";

test("stan po odpowiedzi: sukces = przyznany, zły hasło (401) = odrzucony, inne błędy to nie „odrzucenie dostępu”", () => {
  assert.equal(accessFor({ ok: true, status: 200 }), "granted");
  assert.equal(accessFor({ ok: false, status: 401 }), "denied");
  for (const status of [400, 429, 500, 503]) assert.equal(accessFor({ ok: false, status }), "idle", `status ${status}`);
});

test("etykiety i znaki każdego stanu; czasy są krótkie, żeby nie spowalniać wejścia", () => {
  assert.deepEqual(ACCESS_LABELS, { scanning: "Skanuję…", denied: "Dostęp odrzucony", granted: "Dostęp przyznany" });
  assert.deepEqual(ACCESS_GLYPHS, { scanning: "◉", denied: "△", granted: "✓" });
  assert.ok(GRANTED_MS >= 400 && GRANTED_MS <= 1200);
  assert.ok(SHAKE_MS >= 300 && SHAKE_MS <= 800);
});

test("formularz: skanowanie od wysłania, zły hasło drży i znika, sukces czeka chwilę (bez ruchu wchodzi od razu), a brak sieci nie zawiesza stanu", () => {
  const login = read("app/login.tsx");
  assert.match(login, /setIsBusy\(true\);\s*setError\(""\);\s*setAccess\("scanning"\);/);
  assert.match(login, /const next = accessFor\(res\);\s*setAccess\(next\);/);
  assert.match(login, /if \(motionDisabled\(\)\) enter\(\);\s*else timers\.current\.push\(setTimeout\(enter, GRANTED_MS\)\);/);
  assert.match(login, /if \(next === "denied"\) \{\s*setShake\(true\);\s*timers\.current\.push\(setTimeout\(\(\) => setShake\(false\), SHAKE_MS\)\);/);
  assert.match(login, /\} catch \{[\s\S]*?setAccess\("idle"\);\s*setIsBusy\(false\);\s*return;/, "brak połączenia: skaner i przycisk wracają do normy");
  assert.match(login, /return \(\) => pending\.forEach\(clearTimeout\);/, "timery sprzątane przy odmontowaniu");
});

test("formularz: pigułka z role=\"status\" (czytniki ekranu ogłaszają zmianę), linia skanera tylko w trakcie sprawdzania, drżenie na formularzu", () => {
  const login = read("app/login.tsx");
  assert.match(login, /<p className="login-status" data-access=\{access\} role="status">\s*<span aria-hidden="true">\{ACCESS_GLYPHS\[access\]\} <\/span>\s*\{ACCESS_LABELS\[access\]\}/);
  assert.match(login, /\{access === "scanning" && <span className="scan-line" aria-hidden="true" \/>\}/);
  assert.match(login, /<form onSubmit=\{handleSubmit\} className=\{shake \? "login-shake" : undefined\}>/, "drżenie na formularzu, nie na karcie (ta ma własną animację wejścia)");
  assert.match(login, /\{error && <p className="error">\{error\}<\/p>\}/, "komunikat błędu zostaje dla innych błędów (429, 503, brak sieci)");
  // Zły hasło: widocznie mówi o tym pigułka, więc bez drugiego, czerwonego komunikatu; czytnik ekranu dostaje powód.
  assert.doesNotMatch(login, /setError\("Nieprawidłowe hasło\.?"\)/);
  assert.match(login, /case 401:\s*\/\/[^\n]*\n\s*break;/);
  assert.match(login, /\{access === "denied" && <span className="sr-only"> — nieprawidłowe hasło<\/span>\}/);
});

test("style: tekst pigułki w kolorze tekstu, stan na obrysie; linia skanera ma stały odcień bez ruchu, pas i drżenie tylko w bloku ruchu", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const status = css.match(/\.login-status \{([^}]*)\}/)?.[1] ?? "";
  assert.match(status, /color: var\(--text\);/);
  assert.match(status, /border: 1px solid var\(--ion\);/);
  assert.match(css, /\.login-status\[data-access="denied"\] \{\s*border-color: var\(--danger\);/);
  assert.match(css, /\.scan-line \{\s*position: absolute;\s*inset: 0;[^}]*background: color-mix\(in srgb, var\(--ion\) 14%, transparent\);/);
  const motionAt = css.indexOf("@media (prefers-reduced-motion: no-preference)");
  const motion = css.slice(motionAt);
  assert.match(motion, /\.scan-line \{[^}]*animation: scan-sweep 1\.1s linear infinite;/);
  assert.match(motion, /\.login-shake \{\s*animation: login-shake 0\.45s ease;/);
  assert.ok(!/scan-sweep 1|login-shake 0/.test(css.slice(0, motionAt)), "poza blokiem ruchu brak animacji skanera");
  // Wyłącznik ruchu: linia skanera to stały odcień (reguła z bloku ruchu rysowałaby pas zatrzymany przy krawędzi).
  assert.match(css, /html\[data-motion="off"\] \.scan-line \{\s*background: color-mix\(in srgb, var\(--ion\) 14%, transparent\);/);
  assert.ok(css.indexOf('html[data-motion="off"] .scan-line') < motionAt);
});
