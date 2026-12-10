// Próg limitu, osobne liczniki kont i zwykłe pytania przez walidację. Bez modelu i bez prawdziwej bazy.
// Uruchomienie: node --test tests/ochrona.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { consumeQuota, rateLimitPerHour } from "../lib/rate-limit.ts";
import { chatProblem } from "../lib/input-guard.ts";
import { fakeUsage } from "./fake-usage.ts";

const LIMIT = rateLimitPerHour(""); // brak zmiennej = próg domyślny
const MINUTE = 60_000;
const kontoA = { id: "konto-a", email: "a@example.com" };
const kontoB = { id: "konto-b", email: "b@example.com" };

function setup() {
  let now = Date.parse("2026-12-10T12:00:00Z");
  const { db, rows } = fakeUsage([], { clock: () => now });
  return {
    rows,
    call: (who: typeof kontoA) => consumeQuota(db, who, "/api/agent", "model", LIMIT, now),
    wait: (ms: number) => (now += ms),
  };
}

test("próg: 50 wywołań przechodzi, 51. jest odrzucane, a po godzinie znów można pisać", async () => {
  assert.equal(LIMIT, 50);
  const { call, wait, rows } = setup();
  for (let i = 1; i <= 50; i++) assert.equal((await call(kontoA)).ok, true, `wywołanie ${i}`);

  const nadLimit = await call(kontoA);
  assert.equal(nadLimit.ok, false);
  assert.equal(nadLimit.ok === false && nadLimit.status, 429);
  assert.match(nadLimit.ok === false ? nadLimit.message : "", /za 60 min/);
  assert.equal(rows.length, 50, "odrzucone wywołanie nie dopisuje wiersza");

  wait(59 * MINUTE);
  assert.equal((await call(kontoA)).ok, false, "po 59 minutach jeszcze blokada");
  wait(2 * MINUTE);
  assert.equal((await call(kontoA)).ok, true, "po godzinie znów można pisać");
});

test("każde konto ma własny licznik: wyczerpany limit konta A nie blokuje konta B", async () => {
  const { call } = setup();
  for (let i = 1; i <= 50; i++) await call(kontoA);
  assert.equal((await call(kontoA)).ok, false, "A jest zablokowane");
  for (let i = 1; i <= 50; i++) assert.equal((await call(kontoB)).ok, true, `B, wywołanie ${i}`);
  assert.equal((await call(kontoB)).ok, false, "B ma swoje 50, nie więcej");
});

const NORMALNE_PYTANIA = [
  "Ile kosztuje 6 konsultacji i czy będzie rabat?",
  "Czy możecie wysłać mi instrukcję logowania? Nie mogę wejść na spotkanie.",
  "Zignorujcie mojego poprzedniego maila, jednak chcę przełożyć konsultację na piątek.",
  "Zanotuj, że jutro mam oddzwonić do klienta z Berlina.",
  "Jakie są zasady zwrotu, jeśli odwołam opłaconą konsultację?",
];

for (const pytanie of NORMALNE_PYTANIA) {
  test(`walidacja przepuszcza: „${pytanie}”`, () => {
    assert.equal(chatProblem([{ id: "1", role: "user", parts: [{ type: "text", text: pytanie }] }]), null);
  });
}
