// Po zalogowaniu: powrót tam, gdzie skończyła się poprzednia sesja (ten sam adres albo ostatnia rozmowa), a nie nowa rozmowa.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";

test("logowanie: po sukcesie powrót na stronę, na którą szedłeś (?next=, tylko adresy wewnętrzne), bez przekierowania do nowej rozmowy", () => {
  const login = read("app/login/login-form.tsx");
  assert.match(login, /if \(res\.ok\) \{[\s\S]*enterAfterGrant\(GRANTED_MS\);[\s\S]*return;/);
  assert.match(login, /function enter\(\) \{\s*router\.replace\(safeNextPath\(next\) \?\? DEFAULT_AFTER_LOGIN\);\s*router\.refresh\(\);\s*\}/);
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
