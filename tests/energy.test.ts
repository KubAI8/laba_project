// Koszt dnia jako wskaźnik energii: wypełnienie paska i podpięcie w nagłówku czatu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { ENERGY_REFERENCE_USD, energyPercent } from "../lib/cost-format.ts";


test("energia: procent kosztu względem punktu odniesienia, obcięty do 0–100, odporny na dziwne wartości", () => {
  assert.equal(ENERGY_REFERENCE_USD, 5);
  assert.equal(energyPercent(0), 0);
  assert.equal(energyPercent(1.96), 39);
  assert.equal(energyPercent(2.5), 50);
  assert.equal(energyPercent(5), 100);
  assert.equal(energyPercent(12), 100, "po przekroczeniu pasek zostaje pełny — to nie jest limit");
  assert.equal(energyPercent(-1), 0);
  assert.equal(energyPercent(Number.NaN), 0);
  assert.equal(energyPercent(1, 0), 0, "zły punkt odniesienia nie dzieli przez zero");
  assert.equal(energyPercent(1, 2), 50, "własny punkt odniesienia");
});

test("nagłówek: pasek obok licznika kosztu, z opisem dla czytników, a koszt nigdzie nic nie blokuje", () => {
  const chat = read("app/chat.tsx");
  const counter = read("app/cost.tsx");
  assert.match(counter, /className="energy"\s*role="img"/);
  assert.match(counter, /aria-label=\{`Wskaźnik energii: \$\{energyPercent\(dailyCost\.costUsd\)\}% skali \$\{ENERGY_REFERENCE_USD\} dolarów dziennie`\}/);
  assert.match(counter, /<i style=\{\{ width: `\$\{energyPercent\(dailyCost\.costUsd\)\}%` \}\} \/>/);
  // Ten sam licznik w nagłówku każdej strony po zalogowaniu.
  for (const page of ["chat", "history/page", "profile/page", "upload/page", "dashboard/page", "email-triage/page", "misje/page"]) {
    assert.match(read(`app/${page}.tsx`), /<DailyCostCounter \/>/, page);
  }
  // Czysta wizualizacja: żadnej logiki wyłączającej wysyłanie od kosztu (isBusy nie zależy od dailyCost).
  assert.doesNotMatch(chat, /dailyCost\.costUsd\s*(>|>=)\s*ENERGY_REFERENCE_USD/);
  assert.doesNotMatch(chat, /disabled=\{[^}]*dailyCost/);
});

test("style: tor i wypełnienie z gradientem jon → plazma → słońce o stałej szerokości toru; płynne wypełnianie tylko bez reduced motion", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\.energy \{\s*display: inline-block;\s*width: 56px;\s*height: 4px;/);
  assert.match(css, /\.energy i \{[^}]*linear-gradient\(90deg, var\(--ion\), var\(--plasma\), var\(--solar\)\) left \/ 56px 100% no-repeat;/);
  const motionAt = css.indexOf("@media (prefers-reduced-motion: no-preference)");
  assert.match(css.slice(motionAt), /\.energy i \{\s*transition: width 0\.8s ease;/);
  assert.ok(!/\.energy i \{[^}]*transition/.test(css.slice(0, motionAt)), "przejście tylko w bloku ruchu");
});
