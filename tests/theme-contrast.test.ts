import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_THEME, THEME_SCRIPT, nextTheme, parseTheme } from "../lib/theme.ts";
import { contrast, cssBlock, vars } from "./css-helpers.ts";

// Kontrast wg WCAG 2.1 liczony z prawdziwych wartości w app/globals.css — zmiana koloru, która
// psuje czytelność w którymkolwiek motywie, wywali ten test.
const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

const block = (selector: string) => cssBlock(css, selector);

const dark = vars(block(":root"));
const lightOnly = vars(block(':root[data-theme="light"]'));
const light = { ...dark, ...lightOnly }; // jasny nadpisuje tylko część zmiennych, reszta dziedziczy

const PANEL = ["--bg", "--surface"];
// [opis, kolor tekstu, warstwy tła od spodu, minimum] — 4.5 zwykły tekst, 3 duży tytuł i obrysy.
const PAIRS: [string, string, string[], number][] = [
  ["tekst na stronie", "--text", ["--bg"], 4.5],
  ["szary tekst na stronie", "--muted", ["--bg"], 4.5],
  ["tekst w panelu", "--text", PANEL, 4.5],
  ["szary tekst w panelu", "--muted", PANEL, 4.5],
  ["tekst w polu", "--text", [...PANEL, "--surface-strong"], 4.5],
  ["podpowiedź w polu", "--muted", [...PANEL, "--surface-strong"], 4.5],
  ["odpowiedź agenta", "--text", [...PANEL, "--msg-ai-bg"], 4.5],
  ["koszt pod odpowiedzią", "--muted", [...PANEL, "--msg-ai-bg"], 4.5],
  ["link w odpowiedzi", "--link", [...PANEL, "--msg-ai-bg"], 4.5],
  ["etykieta narzędzia", "--text", [...PANEL, "--msg-ai-bg", "--tool-chip-bg"], 4.5],
  ["podpowiedź (chip)", "--text", [...PANEL, "--chip-bg"], 4.5],
  ["JSON", "--code-text", [...PANEL, "--code-bg"], 4.5],
  ["błąd", "--danger", PANEL, 4.5],
  ["ostrzeżenie", "--warn", PANEL, 4.5],
  ["tytuł (gradient) 1", "--title-1", ["--bg"], 3],
  ["tytuł (gradient) 2", "--title-2", ["--bg"], 3],
  ["tytuł (gradient) 3", "--title-3", ["--bg"], 3],
  ["obrys fokusu", "--focus", ["--bg"], 3],
  ["przycisk 1", "--on-accent", ["--bg", "--btn-1"], 4.5],
  ["przycisk 2", "--on-accent", ["--bg", "--btn-2"], 4.5],
  ["przycisk 3", "--on-accent", ["--bg", "--btn-3"], 4.5],
  ["wiadomość użytkownika 1", "--on-accent", ["--bg", "--user-1"], 4.5],
  ["wiadomość użytkownika 2", "--on-accent", ["--bg", "--user-2"], 4.5],
  ["meta wiadomości użytkownika", "--user-meta", ["--bg", "--user-2"], 4.5],
];

for (const [name, theme] of [["ciemny", dark], ["jasny", light]] as const) {
  test(`kontrast WCAG AA — motyw ${name}`, () => {
    const failures = PAIRS.map(([label, fg, layers, min]) => ({ label, min, ratio: contrast(theme, fg, layers) }))
      .filter(({ ratio, min }) => ratio < min)
      .map(({ label, ratio, min }) => `${label}: ${ratio.toFixed(2)} < ${min}`);
    assert.deepEqual(failures, []);
  });
}

test("„Auto” przy jasnym systemie używa tych samych kolorów co wybrany „Jasny”", () => {
  assert.ok(css.includes('@media (prefers-color-scheme: light) {\n  :root:not([data-theme="dark"]) {'));
  assert.deepEqual(vars(block(':root:not([data-theme="dark"])')), lightOnly);
});

test("przełącznik: Auto → Jasny → Ciemny → Auto; brak wyboru i śmieci w localStorage = Ciemny (domyślny)", () => {
  assert.equal(nextTheme("system"), "light");
  assert.equal(nextTheme("light"), "dark");
  assert.equal(nextTheme("dark"), "system");
  assert.equal(parseTheme("dark"), "dark");
  assert.equal(parseTheme("light"), "light");
  assert.equal(parseTheme("system"), "system", "Auto zapisuje się jawnie");
  assert.equal(parseTheme("<script>"), "dark");
  assert.equal(parseTheme(null), "dark");
  assert.equal(DEFAULT_THEME, "dark");
});

// Uruchamiamy prawdziwy skrypt z <head> na atrapie dokumentu i localStorage.
function runThemeScript(storage: { getItem: (key: string) => string | null }) {
  const attributes: Record<string, string> = {};
  const document = { documentElement: { setAttribute: (name: string, value: string) => (attributes[name] = value) } };
  new Function("document", "localStorage", THEME_SCRIPT)(document, storage);
  return attributes["data-theme"];
}

test("skrypt w <head>: brak wyboru = ciemny, jasny i ciemny z wyboru, „system” zostawia atrybut pusty (Auto), zablokowany localStorage = ciemny", () => {
  const stored = (value: string | null) => ({ getItem: () => value });
  assert.equal(runThemeScript(stored(null)), "dark", "nikt nie wybrał → ciemny");
  assert.equal(runThemeScript(stored("<script>")), "dark", "śmieci → ciemny");
  assert.equal(runThemeScript(stored("light")), "light");
  assert.equal(runThemeScript(stored("dark")), "dark");
  assert.equal(runThemeScript(stored("system")), undefined, "Auto: bez atrybutu, działa preferencja systemu");
  assert.equal(
    runThemeScript({
      getItem: () => {
        throw new Error("zablokowane");
      },
    }),
    "dark",
    "localStorage rzuca wyjątek → ciemny, bez wywrotki",
  );
  assert.match(THEME_SCRIPT, /try\{/);
});

test("przełącznik zapisuje „Auto” jawnie (nie usuwa wpisu), żeby odróżnić je od braku wyboru", () => {
  const toggle = readFileSync(new URL("../app/theme-toggle.tsx", import.meta.url), "utf8");
  assert.ok(!toggle.includes("removeItem"), "brak removeItem — Auto to wpis „system”");
  assert.match(toggle, /setTheme\(next\);\s*applyTheme\(next\);/, "zapis i atrybut robi wspólna funkcja (to samo co w palecie poleceń)");
  const preferences = readFileSync(new URL("../app/preferences.ts", import.meta.url), "utf8");
  assert.match(preferences, /localStorage\.setItem\(THEME_KEY, choice\)/);
  assert.ok(!preferences.includes("removeItem"), "Auto to wpis „system”, nie usunięcie");
  assert.match(toggle, /useState<ThemeChoice>\(DEFAULT_THEME\)/);
});
