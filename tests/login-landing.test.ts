// Po zalogowaniu: powrót tam, gdzie skończyła się poprzednia sesja (ten sam adres albo ostatnia rozmowa), a nie nowa rozmowa.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";

test("logowanie: po sukcesie przeładowanie strony (adres zostaje), bez przekierowania do nowej rozmowy", () => {
  const login = read("app/login.tsx");
  assert.match(login, /if \(res\.ok\) \{[\s\S]*const enter = \(\) => window\.location\.reload\(\);[\s\S]*return;/);
  assert.doesNotMatch(login, /randomUUID|location\.assign/, "żadnego nowego identyfikatora rozmowy po zalogowaniu");
});

test("strona: ?c=<rozmowa> otwiera wskazaną rozmowę, a bez niego wraca ostatnia (tam, gdzie skończyła się sesja)", () => {
  const page = read("app/page.tsx");
  assert.match(page, /if \(isConversationId\(requested\)\) \{[\s\S]*conversationId = requested;/);
  assert.match(page, /\} else if \(supabase\) \{\s*const last = await loadLastConversation\(supabase\);\s*conversationId = last\?\.id;\s*messages = last\?\.messages \?\? \[\];/);
});

test("nowa, pusta rozmowa (z holo-kartami) nadal jest pod ręką: przycisk „Nowa rozmowa” i paleta poleceń", () => {
  assert.match(read("app/new-conversation-button.tsx"), /router\.push\(newConversationHref\(\)\)/);
  assert.match(read("app/command-palette.tsx"), /case "new-conversation":\s*router\.push\(newConversationHref\(\)\);/);
});
