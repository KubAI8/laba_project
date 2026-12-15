// Wykończenie: ikona, podgląd linku, manifest, adres bazowy, motyw na każdej stronie, wspólne skale, podpowiedzi i ekrany stanów.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { read } from "./helpers.ts";
import { BRAND, siteUrl } from "../lib/site.ts";
import { HERO, META, PRODUCT_NAME } from "../lib/landing.ts";
import { THEME_SCRIPT } from "../lib/theme.ts";

const tokenOf = (css: string, name: string) => css.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim();

test("adres bazowy: NEXT_PUBLIC_SITE_URL z „https://” albo bez, śmieci i brak = bez adresu bazowego", () => {
  assert.equal(siteUrl("https://agent.example.app")?.href, "https://agent.example.app/");
  assert.equal(siteUrl("agent.example.app")?.href, "https://agent.example.app/");
  assert.equal(siteUrl("  http://localhost:3000 ")?.host, "localhost:3000");
  for (const bad of [undefined, "", "  ", "http://", "javascript:alert(1)", "ftp://x.pl"]) assert.equal(siteUrl(bad), null, String(bad));
  const layout = read("app/layout.tsx");
  assert.match(layout, /metadataBase: siteUrl\(process\.env\.NEXT_PUBLIC_SITE_URL\) \?\? undefined/);
  assert.match(layout, /description: META\.description/);
  assert.match(layout, /openGraph: \{ type: "website", siteName: PRODUCT_NAME, locale: "pl_PL", title: META\.title/);
  assert.match(layout, /twitter: \{ card: "summary_large_image"/);
  assert.match(layout, /themeColor: \[[\s\S]*?prefers-color-scheme: light[\s\S]*?BRAND\.lightBg[\s\S]*?prefers-color-scheme: dark[\s\S]*?BRAND\.bg/, "pasek przeglądarki: jasny i ciemny wariant");
});

test("kolory marki w kodzie obrazów zgadzają się z paletą NEXUS w nexus.css (ciemny motyw)", () => {
  const css = read("app/nexus.css");
  const dark = css.slice(0, css.indexOf('[data-theme="light"]'));
  assert.equal(tokenOf(dark, "bg")?.toLowerCase(), BRAND.bg);
  assert.equal(tokenOf(dark, "ion")?.toLowerCase(), BRAND.ion);
  assert.equal(tokenOf(dark, "plasma")?.toLowerCase(), BRAND.plasma);
  assert.equal(tokenOf(dark, "solar")?.toLowerCase(), BRAND.solar);
});

test("pliki marki: ikona (3 rozmiary), ikona Apple, obraz podglądu 1200×630 z nazwą i hasłem, twitter-image, manifest bez trybu offline", async () => {
  const files = await readdir("app");
  assert.ok(!files.includes("favicon.ico"), "domyślnego favicon.ico nie ma (ikonę rysuje app/icon.tsx)");
  assert.match(read("app/icon.tsx"), /id: "karta", size: \{ width: 32, height: 32 \}[\s\S]*id: "192"[\s\S]*id: "512"/);
  assert.match(read("app/apple-icon.tsx"), /size = \{ width: 180, height: 180 \}/);
  const og = read("app/opengraph-image.tsx");
  assert.match(og, /size = \{ width: 1200, height: 630 \}/);
  assert.match(og, /PRODUCT_NAME\.toUpperCase\(\)/);
  assert.match(og, /\{HERO\.titleStart\}/);
  assert.match(og, /\{HERO\.titleAccent\}/);
  assert.match(og, /alt = `\$\{PRODUCT_NAME\}: \$\{HERO\.titleStart\} \$\{HERO\.titleAccent\}`/);
  assert.match(read("app/twitter-image.tsx"), /export \{ default, alt, size, contentType \} from "\.\/opengraph-image"/);
  const manifest = read("app/manifest.ts");
  for (const field of ["name:", "short_name: PRODUCT_NAME", "start_url: \"/\"", "display: \"standalone\"", "background_color: BRAND.bg", "theme_color: BRAND.bg", "/icon/192", "/icon/512"]) {
    assert.ok(manifest.includes(field), field);
  }
  assert.doesNotMatch(manifest.replace(/\/\/.*$/gm, ""), /serviceWorker|offline/i, "tylko opis aplikacji, bez trybu offline");
  assert.equal(PRODUCT_NAME, "Agent");
  assert.ok(META.title.startsWith("Agent") && HERO.titleStart.length > 0);
});

test("proxy: pliki marki dostępne bez logowania, dokładnie wymienione (bez prefiksów i innych ścieżek)", () => {
  const proxy = read("lib/auth/proxy.ts");
  const pattern = proxy.match(/const BRAND_FILES = (\/.+\/);/)?.[1];
  assert.ok(pattern);
  const re = eval(pattern!) as RegExp;
  for (const ok of ["/icon/karta", "/icon/192", "/icon/512", "/apple-icon", "/opengraph-image", "/twitter-image", "/manifest.webmanifest", "/robots.txt", "/sitemap.xml", "/llms.txt", "/.well-known/ard.json"]) assert.ok(re.test(ok), ok);
  for (const no of ["/icon", "/icon/999", "/icon/karta/x", "/opengraph-image/x", "/manifest.webmanifest/x", "/admin/dashboard", "/misje", "/apple-icon.png.x", "/icon/../misje", "/robots.txt/x", "/llms.txt.bak", "/.well-known/ard.json/x", "/.well-known/other.json", "/admin/robots.txt"]) assert.ok(!re.test(no), no);
  assert.match(proxy, /const isBrandFile = BRAND_FILES\.test\(path\);/);
});

test("motyw jasny/ciemny: przełącznik w menu ⚙ na każdej stronie, wybór zostaje po odświeżeniu, skrypt ustawia go przed malowaniem", async () => {
  assert.match(THEME_SCRIPT, /localStorage\.getItem\("agent-theme"\)/);
  assert.match(THEME_SCRIPT, /setAttribute\("data-theme"/);
  const layout = read("app/layout.tsx");
  assert.ok(layout.indexOf("<InlineScript html={THEME_SCRIPT} />") < layout.indexOf("<body>"), "skrypt motywu w <head>, przed treścią");
  assert.match(layout, /suppressHydrationWarning/);
  assert.match(read("app/preferences.ts"), /localStorage\.setItem\(THEME_KEY, choice\)/);
  // Menu ⚙ (a w nim motyw) mają: nawigacja aplikacji, ekran logowania, strona powitalna, ekran błędu i brak strony.
  assert.match(read("app/site-nav.tsx"), /<ThemeToggle/);
  for (const file of ["app/login/login-form.tsx", "app/landing/landing.tsx", "app/error.tsx", "app/not-found.tsx"]) assert.match(read(file), /AccountMenu/, file);
  for (const file of ["app/admin/admin-page.tsx", "app/history/page.tsx", "app/misje/page.tsx", "app/briefings/page.tsx", "app/upload/page.tsx", "app/profile/page.tsx", "app/email-triage/page.tsx", "app/dashboard/page.tsx", "app/admin/security/page.tsx"]) {
    assert.match(read(file), /SiteNav/, file);
  }
  assert.match(read("app/chat.tsx"), /SiteNav/);
});

test("wspólne skale w globals.css i ich użycie w sekcji „Wspólne zasady” na końcu nexus.css", () => {
  const globals = read("app/globals.css");
  for (const name of ["space-1", "space-2", "space-3", "space-4", "space-5", "space-6", "text-xs", "text-sm", "text-md", "text-lg", "text-xl", "radius-sm", "control-height"]) {
    assert.ok(tokenOf(globals, name), `--${name} w :root`);
  }
  const nexus = read("app/nexus.css");
  const common = nexus.slice(nexus.indexOf("Wspólne zasady"));
  assert.ok(common.length > 500, "sekcja jest na końcu arkusza (dalej tylko drobne uzupełnienia)");
  for (const rule of [".page-lead", ".panel + .panel", ".panel > h2:not([class])", ".state-box", ".briefing-summary", ".header .title", ".input", ".subtle"]) assert.ok(common.includes(rule), rule);
  assert.match(common, /font-size: var\(--text-sm\)/);
  assert.match(nexus.slice(nexus.indexOf("Wspólne zasady")), /a\.btn,[\s\S]*text-decoration: none;/, "linki-przyciski bez podkreślenia");
  assert.match(nexus, /\.tabs a\.btn\[aria-current\] \{[^}]*outline: 2px solid var\(--focus\)/, "bieżąca zakładka-link jest wyraźnie zaznaczona");
  assert.match(read("app/briefings/page.tsx"), /formatWarsawShort\(briefing\.created_at\)/, "data briefingu krótko, bez strefy w nawiasie");
  assert.doesNotMatch(common.replace(/\/\*[\s\S]*?\*\//g, ""), /#[0-9a-f]{3,8}\b|rgba?\(/i, "sekcja używa tylko zmiennych");
  const px = (name: string) => Number(tokenOf(globals, name)?.replace("px", ""));
  assert.deepEqual([px("space-1"), px("space-2"), px("space-3"), px("space-4"), px("space-5"), px("space-6")], [4, 8, 12, 16, 24, 32]);
});

test("każda strona ma tytuł i podpowiedź pod nim; briefingi bez technicznych nazw zmiennych i bez stylów w kodzie", async () => {
  for (const file of ["app/history/page.tsx", "app/misje/page.tsx", "app/briefings/page.tsx", "app/upload/page.tsx", "app/profile/page.tsx", "app/email-triage/page.tsx", "app/dashboard/page.tsx", "app/admin/security/page.tsx"]) {
    const page = read(file);
    assert.match(page, /<h1 className="title">/, file);
    assert.match(page, /<PageLead>/, `${file}: podpowiedź`);
  }
  const shell = read("app/admin/admin-page.tsx");
  assert.match(shell, /lead && <PageLead>\{lead\}<\/PageLead>/);
  for (const file of ["app/admin/dashboard/page.tsx", "app/admin/users/page.tsx"]) assert.match(read(file), /lead="/, file);
  const briefings = read("app/briefings/page.tsx");
  assert.doesNotMatch(briefings, /SUPABASE_URL|SUPABASE_SECRET_KEY|style=\{\{/);
  assert.match(briefings, /briefing\.status === "ok" \? "gotowy" : briefing\.status/);
  assert.match(read("app/page-lead.tsx"), /className="page-lead"/);
});

test("ekrany stanów po polsku, zwykłym językiem: ładowanie panelu, błąd aplikacji, brak strony; błąd nie pokazuje szczegółów technicznych", () => {
  assert.match(read("app/admin/loading.tsx"), /Wczytuję dane panelu…/);
  assert.match(read("app/admin/loading.tsx"), /role="status"/);
  const error = read("app/error.tsx");
  assert.match(error, /^"use client";/);
  assert.match(error, /Coś poszło nie tak/);
  assert.match(error, /onClick=\{reset\}/);
  assert.doesNotMatch(error.slice(error.indexOf("return (")), /\{error\b/, "szczegóły błędu tylko do konsoli, nie na ekran");
  assert.match(read("app/not-found.tsx"), /Nie ma takiej strony/);
  assert.doesNotMatch(read("app/not-found.tsx") + error, /!/, "bez wykrzykników");
});

// Kontrast WCAG (patrz też docs): tekst i obrysy ostrzeżeń muszą być czytelne w obu motywach.
function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test("kontrast: „Do weryfikacji” i ostrzeżenia czytelne w jasnym i ciemnym motywie (≥ 4,5:1), a nie w --solar", async () => {
  const globals = await readFile("app/globals.css", "utf8");
  const light = globals.match(/:root\[data-theme="light"\] \{[^}]*\}/)![0];
  const lightBg = light.match(/--bg: (#[0-9a-f]{6})/i)![1];
  const lightWarn = light.match(/--warn: (#[0-9a-f]{6})/i)![1];
  const darkWarn = globals.match(/:root \{[^}]*?--warn: (#[0-9a-f]{6})/i)![1];
  assert.ok(contrast(lightWarn, lightBg) >= 4.5, `jasny: ${lightWarn} na ${lightBg} = ${contrast(lightWarn, lightBg).toFixed(1)}`);
  assert.ok(contrast(darkWarn, BRAND.bg) >= 4.5, "ciemny: ostrzeżenie na tle");
  assert.ok(contrast("#ff7a00", lightBg) < 3, "pomarańcz --solar w jasnym motywie jest za słaby dla tekstu (dlatego flaga używa --warn)");
  assert.equal(BRAND.lightBg, lightBg, "theme-color jasny = tło jasnego motywu");
  const nexus = await readFile("app/nexus.css", "utf8");
  assert.match(nexus, /data-review="true"\] \.answer-flag \{\s*border-color: var\(--warn\);/);
  assert.match(nexus, /data-review="true"\] \.answer-flag > span \{\s*color: var\(--warn\);/);
  const landing = await readFile("app/landing/landing.css", "utf8");
  assert.ok(!/(^|[^-])color: var\(--solar\)/.test(landing), "strona powitalna: tekst i ikony nie używają --solar (2:1 w jasnym motywie)");
});

test("podgląd linku: pokazuje adres strony ze zmiennej NEXT_PUBLIC_SITE_URL", async () => {
  const og = await readFile("app/opengraph-image.tsx", "utf8");
  assert.match(og, /siteLabel\(process\.env\.NEXT_PUBLIC_SITE_URL\)/);
  assert.match(og, /color: BRAND\.solar/);
});

test("tytuł AGENT: w jasnym motywie gradient bez pomarańczu (≥ 3:1 dla dużego tekstu), w ciemnym dalej --solar", async () => {
  const nexus = await readFile("app/nexus.css", "utf8");
  assert.match(nexus, /\.title \{[^}]*linear-gradient\(90deg, var\(--ion\), var\(--plasma\), var\(--title-end\), var\(--ion\)\)/);
  assert.match(nexus, /:root \{[\s\S]*?--title-end: var\(--solar\);/, "ciemny: koniec gradientu = --solar");
  const light = [...nexus.matchAll(/--title-end: (#[0-9a-f]{6});/gi)].map((m) => m[1]);
  assert.equal(light.length, 2, "jasny motyw: wartość w obu blokach (przełącznik i tryb systemu)");
  for (const color of light) assert.ok(contrast(color, BRAND.lightBg) >= 3, `${color} na jasnym tle`);
  assert.ok(contrast("#d4009b", BRAND.lightBg) >= 3 && contrast("#2f4bff", BRAND.lightBg) >= 3, "pozostałe kolory gradientu też ≥ 3:1");
});
