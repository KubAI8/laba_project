// Przełącznik „Ruch” w ustawieniach: wybór, skrypt w <head>, podpięcie w menu, sieć w tle, dekodowanie i wyłącznik w CSS.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { DEFAULT_MOTION, MOTION_KEY, MOTION_SCRIPT, nextMotion, parseMotion } from "../lib/motion.ts";

test("wybór ruchu: domyślnie włączony, tylko „off” wyłącza, przełącznik zmienia na przeciwny", () => {
  assert.equal(DEFAULT_MOTION, "on");
  assert.equal(MOTION_KEY, "nexus-motion");
  assert.deepEqual([parseMotion("off"), parseMotion("on"), parseMotion(null), parseMotion("śmieci"), parseMotion(undefined)], ["off", "on", "on", "on", "on"]);
  assert.deepEqual([nextMotion("on"), nextMotion("off")], ["off", "on"]);
});

test("skrypt w <head>: ustawia data-motion=\"off\" tylko przy zapisanym „off”, a zablokowany localStorage nie wywraca strony", () => {
  const run = (stored: string | null, blocked = false) => {
    const attrs: Record<string, string> = {};
    new Function("localStorage", "document", MOTION_SCRIPT)(
      {
        getItem: (key: string) => {
          if (blocked) throw new Error("zablokowany");
          assert.equal(key, "nexus-motion");
          return stored;
        },
      },
      { documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v) } },
    );
    return attrs["data-motion"];
  };
  assert.equal(run("off"), "off");
  assert.equal(run("on"), undefined);
  assert.equal(run(null), undefined);
  assert.equal(run("śmieci"), undefined);
  assert.equal(run(null, true), undefined, "tryb prywatny: ruch włączony, bez błędu");
});

test("menu ustawień: wiersz „Ruch” z przełącznikiem zaraz po motywie, przed wylogowaniem", () => {
  const nav = read("app/site-nav.tsx");
  const account = nav.slice(nav.indexOf("function AccountMenu("), nav.indexOf("export default function SiteNav"));
  const order = ["<ThemeToggle />", '<span className="profile-hint">Ruch</span>', "<MotionToggle />", "Wyloguj"].map((text) => account.indexOf(text));
  assert.ok(order.every((index) => index >= 0));
  assert.deepEqual([...order].sort((a, b) => a - b), order, "kolejność: motyw, ruch, wylogowanie");
});

test("ekran logowania: to samo kółko ustawień co na innych stronach (Motyw i Ruch, bez „Wyloguj”), a tło i animacje reagują już tam", () => {
  const login = read("app/login/login-form.tsx");
  assert.match(login, /<div className="login-theme">\s*<AccountMenu withLogout=\{false\} \/>\s*<\/div>/);
  assert.match(login, /import \{ AccountMenu \} from "\.\.\/site-nav";/);
  const nav = read("app/site-nav.tsx");
  assert.match(nav, /export function AccountMenu\(\{ withLogout = true \}: \{ withLogout\?: boolean \}\)/, "domyślnie z wylogowaniem, jak w doku");
  assert.match(nav, /\{withLogout && \(\s*<div className="account-menu-row" role="none">\s*<span className="profile-hint">Sesja<\/span>\s*<button type="button" role="menuitem" onClick=\{logout\}/, "na logowaniu nie ma „Wyloguj”");
  assert.match(nav, /<AccountMenu \/>/, "dok używa menu z wylogowaniem");
  // Skrypt ruchu jest w <head> layoutu, więc atrybut data-motion działa na każdej stronie, także na logowaniu.
  assert.match(read("app/layout.tsx"), /<InlineScript html=\{MOTION_SCRIPT\} \/>/);
  assert.match(read("app/layout.tsx"), /<NeuralField \/>/);
});

test("przełącznik: zapisuje wybór w localStorage, ustawia i zdejmuje atrybut od razu, przy wymuszeniu przez system jest wyłączony", () => {
  const toggle = read("app/motion-toggle.tsx");
  assert.match(toggle, /setMotion\(next\);\s*applyMotion\(next\);/, "zapis i atrybut robi wspólna funkcja (to samo co w palecie poleceń)");
  assert.match(toggle, /if \(systemReduced\) \{\s*return \(\s*<button type="button" disabled/);
  assert.match(toggle, /Wyłączony \(system\)/);
  const preferences = read("app/preferences.ts");
  assert.match(preferences, /localStorage\.setItem\(MOTION_KEY, choice\)/);
  assert.match(preferences, /if \(choice === "off"\) document\.documentElement\.setAttribute\("data-motion", "off"\);\s*else document\.documentElement\.removeAttribute\("data-motion"\);/);
  assert.match(preferences, /catch \{\s*\/\/ brak dostępu do localStorage — wybór działa/, "zablokowany localStorage nie wywraca zapisu");
});

test("sieć w tle: ruch wyłączony (system lub ustawienia) = jedna statyczna klatka, a zmiana atrybutu działa od razu", () => {
  const field = read("app/neural-field.tsx");
  assert.match(field, /const motionOff = \(\) => reduceMotion\.matches \|\| root\.dataset\.motion === "off";/);
  assert.match(field, /if \(motionOff\(\) \|\| document\.hidden\) return;\s*last = performance\.now\(\);/);
  assert.match(field, /const attributes = new MutationObserver\(applyMode\);\s*attributes\.observe\(root, \{ attributes: true, attributeFilter: \["data-motion", "data-theme"\] \}\);/);
  assert.match(field, /attributes\.disconnect\(\);/, "sprzątanie obserwatora");
});

test("CSS: wyłącznik zatrzymuje animacje i przejścia wszystkiego (także ::before/::after), odsłania elementy ukryte do animacji i chowa nakładkę startu", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(
    css,
    /html\[data-motion="off"\] \*,\s*html\[data-motion="off"\] \*::before,\s*html\[data-motion="off"\] \*::after \{\s*animation-name: none !important;\s*transition-property: none !important;/,
  );
  assert.doesNotMatch(css, /html\[data-motion="off"\] \.boot \{/, "start nie jest chowany: to dane, pokazują się statycznie");
  assert.match(css, /html\[data-motion="off"\] \.boot-line,\s*html\[data-motion="off"\] \.starter-card \{\s*opacity: 1;/);
  // Wyłącznik leży PRZED blokiem ruchu, a ten jest ostatni w pliku (test animacji poza blokiem nadal go odcina).
  assert.ok(css.indexOf('html[data-motion="off"] *,') < css.indexOf("@media (prefers-reduced-motion: no-preference)"));
  // Każdy element ukryty w bloku ruchu (opacity: 0 + animacja) ma w wyłączniku stan końcowy.
  const motion = css.slice(css.indexOf("@media (prefers-reduced-motion: no-preference)"));
  const hiddenUntilAnimated = [...motion.matchAll(/(\.[\w-]+) \{\s*opacity: 0;\s*animation:/g)].map((match) => match[1]).sort();
  assert.deepEqual(hiddenUntilAnimated, [".boot-line", ".starter-card"]);
});
