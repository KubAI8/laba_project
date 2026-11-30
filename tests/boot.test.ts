// Sekwencja startu: linie z prawdziwymi danymi, skrypt „raz na sesję”, podpięcie i style (animacje tylko bez reduced motion).
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { BOOT_KEY, BOOT_SCRIPT, bootLines, documentsLabel, profileState } from "../lib/boot.ts";


test("dokumenty: polska odmiana (1 dokument, 2–4 dokumenty, 5+ i 12–14 dokumentów)", () => {
  assert.deepEqual(
    [0, 1, 2, 4, 5, 11, 12, 14, 22, 24, 25, 112].map(documentsLabel),
    ["0 dokumentów", "1 dokument", "2 dokumenty", "4 dokumenty", "5 dokumentów", "11 dokumentów", "12 dokumentów", "14 dokumentów", "22 dokumenty", "24 dokumenty", "25 dokumentów", "112 dokumentów"],
  );
});

test("stan profilu: niedostępny, wczytany (imię albo preferencje) albo pusty", () => {
  assert.equal(profileState({ name: null, preferences: {}, unavailable: true }), "unavailable");
  assert.equal(profileState({ name: "Kuba", preferences: {} }), "loaded");
  assert.equal(profileState({ name: null, preferences: { styl: "krótko" } }), "loaded");
  assert.equal(profileState({ name: null, preferences: {} }), "empty");
});

test("linie startu: prawdziwe dane z bazy, a awaria albo pusta baza to ostrzeżenie, nie kłamstwo „ONLINE”", () => {
  assert.deepEqual(bootLines({ documents: 3, profile: "loaded", name: "Kuba" }), [
    { label: "NEXUS", value: "ONLINE", tone: "ok" },
    { label: "PAMIĘĆ", value: "3 dokumenty", tone: "ok" },
    { label: "PROFIL", value: "WCZYTANY · Kuba", tone: "ok" },
    { label: "AGENT", value: "GOTOWY", tone: "ok" },
  ]);
  const down = bootLines({ documents: null, profile: "unavailable", name: null });
  assert.deepEqual([down[1].value, down[1].tone, down[2].value, down[2].tone], ["NIEDOSTĘPNA", "warn", "NIEDOSTĘPNY", "warn"]);
  assert.deepEqual([bootLines({ documents: 0, profile: "empty", name: null })[1].value, bootLines({ documents: 0, profile: "empty", name: null })[2].value], ["PUSTA", "PUSTY"]);
  assert.equal(bootLines({ documents: 1, profile: "loaded", name: null })[2].value, "WCZYTANY");
});

test("skrypt w <head>: pomija start tylko gdy karta już go widziała; ruch (system albo ustawienia) nie wpływa na to, czy start się pokaże", () => {
  assert.equal(BOOT_KEY, "nexus-boot");
  assert.doesNotMatch(BOOT_SCRIPT, /prefers-reduced-motion|data-motion/, "start to dane, nie ozdoba — ruch nie decyduje, czy się pokaże");
  assert.match(BOOT_SCRIPT, /sessionStorage\.getItem\("nexus-boot"\)/);
  assert.match(BOOT_SCRIPT, /setAttribute\("data-boot","pending"\)/);
  assert.match(BOOT_SCRIPT, /catch\(e\)\{\}/, "zablokowany sessionStorage nie wywraca strony");
  // Zachowanie: uruchamiamy skrypt na atrapach przeglądarki.
  const run = (reduced: boolean, seen: boolean, motionOff = false) => {
    const attrs: Record<string, string> = {};
    new Function("matchMedia", "sessionStorage", "document", BOOT_SCRIPT)(
      () => ({ matches: reduced }),
      { getItem: () => (seen ? "1" : null) },
      {
        documentElement: {
          setAttribute: (k: string, v: string) => (attrs[k] = v),
          getAttribute: (k: string) => (k === "data-motion" && motionOff ? "off" : null),
        },
      },
    );
    return attrs["data-boot"];
  };
  assert.equal(run(false, false), "pending");
  assert.equal(run(true, false), "pending", "system ogranicza ruch: start jest, tylko statyczny");
  assert.equal(run(false, true), undefined, "ta karta już widziała start");
  assert.equal(run(false, false, true), "pending", "ruch wyłączony w ustawieniach strony: start jest, tylko statyczny");
  assert.equal(run(true, true, true), undefined, "już widziany ma pierwszeństwo");
});

test("podpięcie: skrypt w head layoutu, dane z serwera w page, nakładka w czacie, czyszczenie znacznika na ekranie logowania", () => {
  assert.match(read("app/layout.tsx"), /<InlineScript html=\{THEME_SCRIPT\} \/>\s*<InlineScript html=\{MOTION_SCRIPT\} \/>\s*<InlineScript html=\{BOOT_SCRIPT\} \/>/, "skrypt ruchu przed skryptem startu, który go czyta");
  const page = read("app/page.tsx");
  assert.match(page, /const documentsPromise = countDocuments\(supabase\);/);
  assert.match(page, /const result = await countStoredDocuments\(supabase\);\s*return result\.ok \? result\.count : null;/, "sam licznik (head), bez pobierania listy");
  assert.match(page, /bootLines\(\{ documents: await documentsPromise, profile: profileState\(profile\), name: profileName \}\)/);
  assert.match(page, /bootLines=\{lines\}/);
  assert.match(page, /catch \{\s*return null;\s*\}/, "błąd bazy = null, nie wywrotka");
  assert.match(read("app/chat.tsx"), /<main className="app app-b">\s*<BootSequence lines=\{bootLines\} \/>/);
  assert.match(read("app/login/login-form.tsx"), /sessionStorage\.removeItem\(BOOT_KEY\)/);
  const component = read("app/boot-sequence.tsx");
  assert.match(component, /if \(root\.dataset\.boot !== "pending"\) return;/);
  assert.match(component, /sessionStorage\.setItem\(BOOT_KEY, "1"\)/);
  assert.match(component, /<div className="boot" aria-hidden="true">/, "dekoracja, czytniki ekranu ją pomijają");
  assert.match(component, /if \(performance\.now\(\) - startedAt > 300\) delete root\.dataset\.boot;/);
});

test("style: nakładka tylko przy pending i bez ruchu ukryta; animacje startu tylko w bloku prefers-reduced-motion: no-preference", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\.boot \{\s*display: none;\s*position: fixed;\s*inset: 0;[^}]*pointer-events: none;/);
  assert.match(css, /html\[data-boot="pending"\] \.boot \{\s*display: flex;/);
  // Bez ruchu nakładka NIE jest chowana — to te same dane, statycznie; zdejmuje ją komponent po BOOT_STATIC_MS.
  assert.doesNotMatch(css, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(css, /html\[data-motion="off"\] \.boot \{/);
  const component = read("app/boot-sequence.tsx");
  assert.match(component, /setTimeout\(\(\) => delete root\.dataset\.boot, motionDisabled\(\) \? BOOT_STATIC_MS : BOOT_TOTAL_MS\);/);
  const staticMs = Number(read("lib/boot.ts").match(/BOOT_STATIC_MS = (\d+)/)?.[1]);
  assert.ok(staticMs >= 1000 && staticMs < Number(read("lib/boot.ts").match(/BOOT_TOTAL_MS = (\d+)/)?.[1]), "statyczny start krótszy niż animowany, ale czytelny");
  const motionAt = css.indexOf("@media (prefers-reduced-motion: no-preference)");
  const motion = css.slice(motionAt);
  assert.match(motion, /\.boot \{\s*animation: boot-out 0\.5s ease 4\.9s forwards;/);
  assert.match(motion, /\.boot-line \{\s*opacity: 0;\s*animation: boot-in 0\.5s ease forwards;\s*animation-delay: calc\(700ms \+ var\(--i\) \* 900ms\);/);
  // Czas sprzątania znacznika nie krótszy niż cała animacja, żeby nakładka nie znikała przed końcem gaszenia.
  assert.ok(Number(read("lib/boot.ts").match(/BOOT_TOTAL_MS = (\d+)/)?.[1]) >= 4900 + 500);
  assert.ok(!/boot-(in|out) 0/.test(css.slice(0, motionAt)), "poza blokiem ruchu brak animacji startu");
  assert.match(css, /\.boot-value\[data-tone="ok"\]::before \{\s*content: "● ";\s*color: var\(--ion\);/);
});

test("scenariusz startu: najpierw pusty ekran, linie wyraźnie jedna po drugiej, czas na przeczytanie ostatniej i dopiero gaśnięcie", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const motion = css.slice(css.indexOf("@media (prefers-reduced-motion: no-preference)"));
  const [lead, step] = (motion.match(/animation-delay: calc\((\d+)ms \+ var\(--i\) \* (\d+)ms\);/) ?? []).slice(1).map(Number);
  const fadeIn = Number(motion.match(/animation: boot-in ([\d.]+)s/)?.[1]) * 1000;
  const [fadeOut, outAt] = (motion.match(/animation: boot-out ([\d.]+)s ease ([\d.]+)s forwards;/) ?? []).slice(1).map((value) => Number(value) * 1000);
  const lines = bootLines({ documents: 3, profile: "loaded", name: "Kuba" }).length;
  assert.ok(lead >= 600, "pusty ekran zanim cokolwiek się pojawi");
  assert.ok(step >= 800 && step > fadeIn, "następna linia startuje dopiero po tym, jak poprzednia jest w pełni widoczna (nie wyglądają jak jedna)");
  const lastFullyVisible = lead + (lines - 1) * step + fadeIn;
  assert.ok(outAt - lastFullyVisible >= 900, `ostatnia linia ma ≥ 0,9 s na przeczytanie (jest ${outAt - lastFullyVisible} ms)`);
  const total = Number(read("lib/boot.ts").match(/BOOT_TOTAL_MS = (\d+)/)?.[1]);
  assert.ok(outAt + fadeOut <= total, "całość nie dłuższa niż sprzątanie komponentu");
});
