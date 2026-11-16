import { test } from "node:test";
import assert from "node:assert/strict";
import { getWarsawTime } from "../lib/current-time.ts";

test("aktualnyCzas: zimą Warszawa to UTC+1", () => {
  const result = getWarsawTime(new Date("2026-11-16T23:30:00Z"));
  // 23:30 UTC to już 17 listopada w Polsce — test pilnuje strefy czasowej.
  assert.deepEqual(result, {
    data: "2026-11-17",
    dzienTygodnia: "wtorek",
    godzina: "00:30",
    strefa: "Europe/Warsaw",
  });
});

test("aktualnyCzas: latem Warszawa to UTC+2", () => {
  const result = getWarsawTime(new Date("2026-07-01T10:00:00Z"));
  assert.equal(result.godzina, "12:00");
  assert.equal(result.dzienTygodnia, "środa");
});
