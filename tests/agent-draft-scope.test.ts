// Poprawka z testu na żywo (15.12.2026, test 10c): klient napisał, że od tygodnia nie śpi, a agent wyszukał w internecie angielską stronę
// medyczną i wstawił do szkicu radę „skontaktować się z lekarzem” z linkiem. Szkic dla klienta ma dotyczyć sprawy klienta i firmy:
// bez linków spoza bazy wiedzy i bez porad zdrowotnych, prawnych i finansowych, a wyszukiwanie w internecie służy pracownikowi.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AGENT_INSTRUCTIONS } from "../lib/chat-instructions.ts";

test("instrukcja: szkic dla klienta bez linków spoza bazy wiedzy i bez porad zdrowotnych, prawnych i finansowych", () => {
  assert.match(AGENT_INSTRUCTIONS, /nie wstawiaj do niego linków do stron spoza bazy wiedzy ani porad zdrowotnych,\s+prawnych czy finansowych/);
  assert.match(AGENT_INSTRUCTIONS, /także gdy klient pisze o swoim zdrowiu lub kłopotach/);
});

test("instrukcja: przy kłopotach klienta okazujemy zrozumienie i przekazujemy sprawę pracownikowi", () => {
  assert.match(AGENT_INSTRUCTIONS, /okaż zrozumienie, przekaż sprawę pracownikowi\s+i nic ponad to/);
});

test("instrukcja: wyszukiwanie w internecie dla pracownika, po polsku, bez adresów i obcojęzycznych wyników w szkicu", () => {
  assert.match(AGENT_INSTRUCTIONS, /Wyszukiwanie w internecie służy ustaleniu faktów dla pracownika/);
  assert.match(AGENT_INSTRUCTIONS, /bez adresu strony/);
  assert.match(AGENT_INSTRUCTIONS, /szukaj po polsku, a wyników obcojęzycznych nie przepisuj do szkicu/);
});

test("istniejące zasady zostają: o firmie nie szukamy w internecie, a aktualności nadal przez wyszukiwanie", () => {
  assert.match(AGENT_INSTRUCTIONS, /Na pytania o firmę nie używaj wyszukiwarki internetowej ani własnej wiedzy/);
  assert.match(AGENT_INSTRUCTIONS, /użyj wyszukiwania i oprzyj odpowiedź na źródłach/);
});
