// Poprawka z testu na żywo (15.12.2026, test 11): szkic odpowiedzi na skargę był sztywny, powtarzał szczegół zdrowotny klienta
// i kończył się terminem reklamacji z regulaminu. Instrukcja opisuje teraz budowę szkicu przy skargach i trudnych sytuacjach.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AGENT_INSTRUCTIONS } from "../lib/chat-instructions.ts";

test("instrukcja: skargi mają szkic z czterech części — zrozumienie, podziękowanie, przejęcie przez pracownika, jedno pytanie", () => {
  assert.match(AGENT_INSTRUCTIONS, /Skargi i trudne sytuacje klienta \(reklamacja, złość, kłopoty osobiste\)/);
  assert.match(AGENT_INSTRUCTIONS, /Szkic ma cztery krótkie części/);
  assert.match(AGENT_INSTRUCTIONS, /podziękowanie za wiadomość/);
  assert.match(AGENT_INSTRUCTIONS, /sprawę przejmie pracownik/);
  assert.match(AGENT_INSTRUCTIONS, /jedno pytanie o szczegóły potrzebne pracownikowi/);
});

test("instrukcja: bez cytowania szczegółów zdrowotnych klienta i bez terminów z regulaminu, gdy klient o nie nie pyta", () => {
  assert.match(AGENT_INSTRUCTIONS, /bez cytowania szczegółów zdrowotnych, finansowych\s+ani osobistych klienta/);
  assert.match(AGENT_INSTRUCTIONS, /Terminów i procedury reklamacji z regulaminu nie podawaj, chyba że klient o nie pyta/);
});

test("instrukcja: bez obietnic i przyznania winy oraz bez urzędowych formułek", () => {
  assert.match(AGENT_INSTRUCTIONS, /bez obietnicy terminu, rozwiązania,\s+zwrotu, rabatu i bez przyznania winy/);
  assert.match(AGENT_INSTRUCTIONS, /bez urzędowych formułek/);
});

test("zasady z poprzednich poprawek zostają: bez linków i porad spoza firmy, netto i VAT z bazy", () => {
  assert.match(AGENT_INSTRUCTIONS, /nie wstawiaj do niego linków do stron spoza bazy wiedzy/);
  assert.match(AGENT_INSTRUCTIONS, /Stawkę VAT bierz z każdego miejsca w bazie/);
});
