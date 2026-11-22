// Po zalogowaniu: nowa, pusta rozmowa z holo-kartami zamiast ostatniej rozmowy z historii.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isConversationId } from "../lib/conversations.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("logowanie: po sukcesie przekierowanie do świeżej rozmowy (?c=<uuid>), a nie przeładowanie do ostatniej", () => {
  const login = read("app/login.tsx");
  assert.match(login, /if \(res\.ok\) \{[\s\S]*window\.location\.assign\(`\/\?c=\$\{crypto\.randomUUID\(\)\}`\);[\s\S]*return;/);
  assert.doesNotMatch(login, /window\.location\.reload\(\)/);
});

test("świeży identyfikator jest rozpoznawany jako rozmowa (strona otwiera pustą rozmowę, nie ostatnią)", () => {
  assert.ok(isConversationId(crypto.randomUUID()));
  const page = read("app/page.tsx");
  assert.match(page, /if \(isConversationId\(requested\)\) \{[\s\S]*conversationId = requested;/);
  assert.match(page, /if \(supabase\) \(\{ messages, running, pendingText \} = await loadConversationView\(supabase, requested\)\);/);
});
