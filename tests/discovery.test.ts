// Paczka dla robotów i agentów: robots.txt, sitemap.xml, llms.txt, ard.json (lib/discovery.ts). Wszystko publiczne, nic z /admin ani z danymi.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { ardManifest, DEFAULT_SITE, llmsTxt, PRIVATE_PATHS, PUBLIC_PAGES, siteOrigin } from "../lib/discovery.ts";

test("adres: z NEXT_PUBLIC_SITE_URL, a bez niej agentnova.pl", () => {
  assert.equal(siteOrigin("https://agentnova.pl/"), "https://agentnova.pl");
  assert.equal(siteOrigin("agentnova.pl"), "https://agentnova.pl");
  assert.equal(siteOrigin(undefined), DEFAULT_SITE);
  assert.equal(siteOrigin("javascript:alert(1)"), DEFAULT_SITE);
});

test("llms.txt: nagłówek H1, opis i linki do stron publicznych (wymóg audytu Lighthouse)", () => {
  const text = llmsTxt("https://agentnova.pl");
  assert.match(text, /^# Agent\n/);
  assert.match(text, /\n> .+/);
  for (const page of PUBLIC_PAGES) assert.ok(text.includes(`](https://agentnova.pl${page.path})`), page.path);
  assert.ok(text.includes("](https://agentnova.pl/sitemap.xml)") && text.includes("](https://agentnova.pl/.well-known/ard.json)"));
  for (const path of PRIVATE_PATHS) assert.ok(!text.includes(`https://agentnova.pl${path}`), `nie linkujemy ${path}`);
});

test("ard.json: wpisy z identyfikatorem urn:air, nazwą, typem i dokładnie jednym z url/data; 2–5 przykładowych zapytań", () => {
  const { entries } = ardManifest("https://agentnova.pl");
  assert.ok(entries.length >= 1);
  for (const entry of entries) {
    assert.match(entry.identifier, /^urn:air:[a-z0-9.-]+:[a-z0-9:-]+$/);
    assert.ok(entry.displayName && entry.type);
    assert.equal(Number("url" in entry) + Number("data" in entry), 1);
    assert.ok(entry.representativeQueries.length >= 2 && entry.representativeQueries.length <= 5);
  }
  assert.equal(entries[0].identifier, "urn:air:agentnova.pl:agent");
});

test("robots, sitemap i trasy: strony prywatne wykluczone, publiczne w mapie, pliki dostępne bez logowania", () => {
  const robots = read("app/robots.ts");
  assert.match(robots, /allow: "\/"/);
  assert.match(robots, /disallow: \[\.\.\.PRIVATE_PATHS\]/);
  assert.ok(PRIVATE_PATHS.includes("/admin") && PRIVATE_PATHS.includes("/api") && PRIVATE_PATHS.includes("/dashboard"));
  assert.ok(!PUBLIC_PAGES.some((page) => PRIVATE_PATHS.some((priv) => (page.path as string) === priv || page.path.startsWith(`${priv}/`))));
  assert.match(read("app/sitemap.ts"), /PUBLIC_PAGES\.map/);
  assert.match(read("app/llms.txt/route.ts"), /text\/markdown/);
  assert.match(read("app/.well-known/ard.json/route.ts"), /Response\.json\(ardManifest\(siteOrigin\(process\.env\.NEXT_PUBLIC_SITE_URL\)\)\)/);
  assert.match(read("app/manifest.ts"), /id: "\/"/);
});
