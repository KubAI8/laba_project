// Powitanie na początku nowej rozmowy: wyśrodkowane w pustym oknie czatu, znika po pierwszej wiadomości.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { greetingText } from "../lib/greeting.ts";

const chat = readFileSync(new URL("../app/chat.tsx", import.meta.url), "utf8");

test("powitanie: po imieniu albo z pytaniem o zwracanie się", () => {
  assert.match(greetingText("Jakub"), /^Cześć, Jakub\. /);
  assert.match(greetingText("Jakub"), /Wklej zadania na ten tydzień jednym ciągiem/);
  assert.doesNotMatch(greetingText(null), /!/, "bez wykrzykników (PRODUKT.md)");
  assert.match(greetingText(null), /Jak mam się do Ciebie zwracać\?/);
});

test("powitanie: wyśrodkowany napis w pustym czacie (znika, gdy są wiadomości), a nie dymek na górze", () => {
  const start = chat.indexOf("{messages.length === 0 && (");
  assert.ok(start > 0, "powitanie jest pokazywane tylko, gdy czat jest pusty");
  // Nowa osoba (profil bez odpowiedzi) dostaje w tym miejscu „odprawę załogi” z własnym powitaniem (tests/onboarding.test.ts);
  // każdy inny wchodzi na zwykłe powitanie.
  const block = chat.slice(start, start + 420);
  assert.match(block, /className="empty"/);
  assert.match(block, /greetingText\(profileName\)/);
  assert.match(block, /<OnboardingCard /);
  assert.doesNotMatch(block, /msg-ai/);
});
