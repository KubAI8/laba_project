// Skaner dostępu na logowaniu: stany z prawdziwych odpowiedzi serwera, odliczanie blokady, podpięcie w formularzu i style.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import {
  ACCESS_GLYPHS,
  ACCESS_LABELS,
  ACCESS_SR_HINTS,
  GRANTED_MS,
  LOCK_FALLBACK_S,
  LOCK_MAX_S,
  SHAKE_MS,
  accessFor,
  retryAfterSeconds,
} from "../lib/access-status.ts";

test("stan po odpowiedzi: sukces = przyznany, 401 = odrzucony, 429 = blokada, 503 = niedostępne, reszta = błąd", () => {
  assert.equal(accessFor({ ok: true, status: 200 }), "granted");
  assert.equal(accessFor({ ok: true, status: 204 }), "granted");
  assert.equal(accessFor({ ok: false, status: 401 }), "denied");
  assert.equal(accessFor({ ok: false, status: 429 }), "locked");
  assert.equal(accessFor({ ok: false, status: 503 }), "unavailable");
  for (const status of [400, 404, 500, 502]) assert.equal(accessFor({ ok: false, status }), "failed", `status ${status}`);
});

test("czas blokady z nagłówka Retry-After: liczba sekund, a brak, śmieci i wartości skrajne dają bezpieczny czas", () => {
  assert.equal(retryAfterSeconds("60"), 60);
  assert.equal(retryAfterSeconds("180"), 180);
  assert.equal(retryAfterSeconds("900"), 900);
  assert.equal(retryAfterSeconds("5 sekund"), 5, "parseInt czyta początek");
  assert.equal(retryAfterSeconds(null), LOCK_FALLBACK_S);
  for (const bad of ["", "abc", "0", "-5", "NaN"]) assert.equal(retryAfterSeconds(bad), LOCK_FALLBACK_S, bad);
  assert.equal(retryAfterSeconds("999999"), LOCK_MAX_S, "nie odliczamy w nieskończoność");
});

test("etykiety i znaki każdego stanu; błędy mówią same za siebie (bez osobnego czerwonego akapitu); czasy są krótkie", () => {
  assert.deepEqual(Object.keys(ACCESS_LABELS), ["scanning", "denied", "granted", "locked", "unavailable", "failed", "loggedout"]);
  assert.deepEqual(Object.keys(ACCESS_GLYPHS), Object.keys(ACCESS_LABELS));
  assert.equal(ACCESS_LABELS.denied, "Dostęp odrzucony");
  assert.match(ACCESS_LABELS.locked, /Za dużo prób/);
  assert.match(ACCESS_LABELS.unavailable, /brak konfiguracji serwera/);
  assert.match(ACCESS_LABELS.failed, /spróbuj ponownie/);
  assert.deepEqual(ACCESS_SR_HINTS, { denied: "nieprawidłowy e-mail lub hasło" });
  assert.ok(GRANTED_MS >= 400 && GRANTED_MS <= 1200);
  assert.ok(SHAKE_MS >= 300 && SHAKE_MS <= 800);
});

test("formularz: skanowanie od wysłania, drżenie tylko przy złym haśle, sukces czeka chwilę (bez ruchu od razu), brak sieci nie zawiesza stanu", () => {
  const login = read("app/login/login-form.tsx");
  assert.match(login, /setIsBusy\(true\);\s*setAccess\("scanning"\);/);
  assert.match(login, /const state = accessFor\(res\);\s*setAccess\(state\);/);
  assert.match(login, /if \(motionDisabled\(\)\) enter\(\);\s*else timers\.current\.push\(setTimeout\(enter, delayMs\)\);/);
  assert.match(login, /enterAfterGrant\(GRANTED_MS\);/, "po dobrym logowaniu pigułka „Dostęp przyznany” jest widoczna przez GRANTED_MS");
  assert.match(login, /if \(state === "denied"\) \{\s*setShake\(true\);\s*timers\.current\.push\(setTimeout\(\(\) => setShake\(false\), SHAKE_MS\)\);/);
  assert.match(login, /\} catch \{[\s\S]*?setAccess\("failed"\);\s*setIsBusy\(false\);\s*return;/, "brak połączenia: pigułka błędu, przycisk wraca do normy");
  assert.match(login, /return \(\) => pending\.forEach\(clearTimeout\);/, "timery sprzątane przy odmontowaniu");
});

test("blokada: czas z Retry-After, odliczanie co sekundę do zera, po czym wraca stan spoczynku; odliczanie tylko dla oka", () => {
  const login = read("app/login/login-form.tsx");
  assert.match(login, /setLockUntil\(current \+ retryAfterSeconds\(res\.headers\.get\("Retry-After"\)\) \* 1000\);/);
  assert.match(login, /if \(access !== "locked"\) return;\s*const tick = \(\) => \{\s*const current = Date\.now\(\);\s*setNow\(current\);\s*if \(current >= lockUntil\) setAccess\("idle"\);\s*\};\s*tick\(\);\s*const timer = setInterval\(tick, 1000\);\s*return \(\) => clearInterval\(timer\);/);
  assert.match(login, /\{access === "locked" && \(\s*<span className="login-countdown" aria-hidden="true">\s*\{" "\}\s*\{formatClock\(Math\.max\(0, lockUntil - now\)\)\}/);
});

test("formularz: wszystkie komunikaty w jednej pigułce z role=\"status\", w stałym miejscu; dawnego czerwonego akapitu i stanu błędu już nie ma", () => {
  const login = read("app/login/login-form.tsx");
  assert.match(login, /<div className="login-feedback">\s*\{access !== "idle" && \(\s*<p className="login-status" data-access=\{access\} role="status">/);
  assert.match(login, /<span aria-hidden="true">\{ACCESS_GLYPHS\[access\]\} <\/span>\s*\{label\}/);
  assert.match(login, /const label = detail \|\| \(access !== "idle" \? ACCESS_LABELS\[access\] : ""\);/, "konkretny komunikat (np. rejestracji) zastępuje domyślny napis stanu");
  assert.match(login, /\{!detail && ACCESS_SR_HINTS\[access\] && <span className="sr-only"> — \{ACCESS_SR_HINTS\[access\]\}<\/span>\}/);
  assert.match(login, /\{access === "scanning" && <span className="scan-line" aria-hidden="true" \/>\}/);
  assert.match(login, /<form onSubmit=\{handleSubmit\} className=\{shake \? "login-form login-shake" : "login-form"\}>/, "drżenie na formularzu, nie na karcie (ta ma własną animację wejścia)");
  assert.doesNotMatch(login, /className="error"|setError/, "bez osobnego czerwonego komunikatu i stanu błędu");
});

test("style: stałe miejsce na komunikat, tekst w kolorze tekstu, stany na obrysie; linia skanera stała bez ruchu, pas i drżenie tylko w bloku ruchu", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\.login-feedback \{\s*min-height: 4\.5rem;/);
  const status = css.match(/\.login-status \{([^}]*)\}/)?.[1] ?? "";
  assert.match(status, /color: var\(--text\);/);
  assert.match(status, /border: 1px solid var\(--ion\);/);
  assert.match(css, /\.login-status\[data-access="denied"\],\s*\.login-status\[data-access="failed"\] \{\s*border-color: var\(--danger\);/);
  assert.match(css, /\.login-status\[data-access="locked"\],\s*\.login-status\[data-access="unavailable"\] \{\s*border-color: var\(--warn\);/);
  assert.match(css, /\.login-countdown \{[^}]*font-variant-numeric: tabular-nums;/);
  assert.match(css, /\.scan-line \{\s*position: absolute;\s*inset: 0;[^}]*background: color-mix\(in srgb, var\(--ion\) 14%, transparent\);/);
  const motionAt = css.indexOf("@media (prefers-reduced-motion: no-preference)");
  const motion = css.slice(motionAt);
  assert.match(motion, /\.scan-line \{[^}]*animation: scan-sweep 1\.1s linear infinite;/);
  assert.match(motion, /\.login-shake \{\s*animation: login-shake 0\.45s ease;/);
  assert.ok(!/scan-sweep 1|login-shake 0/.test(css.slice(0, motionAt)), "poza blokiem ruchu brak animacji skanera");
  assert.match(css, /html\[data-motion="off"\] \.scan-line \{\s*background: color-mix\(in srgb, var\(--ion\) 14%, transparent\);/);
  assert.ok(css.indexOf('html[data-motion="off"] .scan-line') < motionAt);
});
