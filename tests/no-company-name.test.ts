// Nazwa „Studio Nova” była pozostałością z wcześniejszych lekcji (tytuł karty, powitanie, podpowiedzi, instrukcje, klucze w przeglądarce).
// Ten test pilnuje, żeby nie wróciła do kodu aplikacji, instrukcji agenta ani dokumentów bazy wiedzy. Dokumenty z oddanych zadań domowych
// w docs/ opisują, jak było wtedy, więc ich nie sprawdzamy.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

async function listFiles(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await listFiles(path)));
    else if (/\.(tsx?|css|md|mjs)$/.test(entry.name)) out.push(path);
  }
  return out;
}

const NAME = /studi(o|a|u|em|om)[\s_-]?nova/i;

test("nazwy „Studio Nova” nie ma w kodzie aplikacji, instrukcjach agenta ani dokumentach bazy wiedzy", async () => {
  const files = [...(await listFiles("app")), ...(await listFiles("lib")), ...(await listFiles("docs/baza-wiedzy"))];
  assert.ok(files.length > 50, "przeszukano całą aplikację");
  for (const file of files) {
    const source = await readFile(file, "utf8");
    assert.doesNotMatch(source, NAME, `${file}: pozostałość nazwy firmy`);
  }
});

test("tytuł karty to „Agent”, a klucze zapisane w przeglądarce i nazwy pobieranych obrazów też są bez nazwy firmy", async () => {
  // Tytuł karty to nazwa produktu z lib/landing.ts, a ta nie zawiera nazwy firmy.
  assert.match(await readFile("app/layout.tsx", "utf8"), /title: PRODUCT_NAME,/);
  assert.match(await readFile("lib/landing.ts", "utf8"), /PRODUCT_NAME = "Agent"/);
  assert.match(await readFile("app/login/page.tsx", "utf8"), /title: "Logowanie · Agent"/);
  assert.match(await readFile("lib/theme.ts", "utf8"), /THEME_KEY = "agent-theme"/);
  const chat = await readFile("app/chat.tsx", "utf8");
  assert.match(await readFile("app/cost.tsx", "utf8"), /COST_KEY = "agent-koszt-dzis"/);
  assert.match(chat, /agent-obraz\./);
});
