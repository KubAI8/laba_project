// Holo-karty w pustej rozmowie: dane, wstawianie polecenia do pola (bez wysyłania) i style.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { STARTER_CARDS } from "../lib/starter-cards.ts";
import { MAX_IMAGE_PROMPT_LENGTH } from "../lib/images.ts";
import { EXAMPLE_PROMPT } from "../lib/landing.ts";


test("karty: przykład produktu na początku, potem cztery polecenia ze świata firmy, unikalne, z sigilem i tytułem, opis obrazu mieści się w limicie generatora", () => {
  assert.deepEqual(STARTER_CARDS.map((card) => card.id), ["plan-tygodnia", "cennik", "promocje", "zasady", "obraz"]);
  const plan = STARTER_CARDS[0];
  assert.equal(plan.prompt, EXAMPLE_PROMPT, "to samo pytanie co na stronie powitalnej");
  assert.equal(plan.featured, true);
  assert.equal(STARTER_CARDS.filter((card) => card.featured).length, 1, "wyróżniona jest tylko jedna karta");
  assert.equal(new Set(STARTER_CARDS.map((card) => card.id)).size, STARTER_CARDS.length);
  assert.equal(new Set(STARTER_CARDS.map((card) => card.prompt)).size, STARTER_CARDS.length);
  for (const card of STARTER_CARDS) {
    assert.ok(card.prompt.trim().length > 5 && card.title.trim() !== "" && [...card.sigil].length === 1, card.id);
  }
  const image = STARTER_CARDS.find((card) => card.id === "obraz")!;
  assert.ok(image.prompt.length <= MAX_IMAGE_PROMPT_LENGTH, "opis obrazu nie przekracza limitu");
  assert.ok(image.hint, "karta obrazu podpowiada, że generowanie jest w menu „+”");
});

test("czat: karty tylko w pustej rozmowie (po powitaniu), kliknięcie wstawia tekst do pola i ustawia kursor, niczego nie wysyła", () => {
  const chat = read("app/chat.tsx");
  // Powitanie (zwykłe albo „odprawa załogi” dla nowej osoby), a pod nim holo-karty.
  assert.match(chat, /\{messages\.length === 0 && \(\s*<div className="empty-state">\s*\{onboarding \? \([\s\S]*?\) : \(\s*<p className="empty">\{greetingText\(profileName\)\}<\/p>\s*\)\}\s*<StarterCards onPick=\{pickStarter\} disabled=\{isBusy\} \/>/);
  const handler = chat.slice(chat.indexOf("function pickStarter"), chat.indexOf("function handleSubmit"));
  assert.match(handler, /setInput\(prompt\);\s*textInputRef\.current\?\.focus\(\);/);
  assert.doesNotMatch(handler, /sendMessage|handleSubmit|fetch/, "wysyła dopiero użytkownik");
  assert.match(chat, /<textarea\s*ref=\{textInputRef\}/);
  const cards = read("app/starter-cards.tsx");
  assert.match(cards, /onClick=\{\(\) => onPick\(card\.prompt\)\}/);
  assert.match(cards, /disabled=\{disabled\}/);
  assert.match(cards, /<span className="sigil" aria-hidden="true">/);
});

test("style: dwie kolumny (jedna na telefonie), poświata po najechaniu i fokus, karty wjeżdżają tylko bez reduced motion", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\.starter-cards \{\s*display: grid;\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
  assert.match(css, /@media \(max-width: 480px\) \{\s*\.starter-cards \{\s*grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(css, /\.starter-card:focus-visible \{\s*outline: 2px solid var\(--focus\);/);
  assert.match(css, /\.starter-card-featured \{\s*grid-column: 1 \/ -1;/, "przykład produktu na całą szerokość siatki");
  assert.match(read("app/starter-cards.tsx"), /card\.featured \? "starter-card starter-card-featured" : "starter-card"/);
  assert.match(css, /\.starter-card-prompt \{[^}]*color: var\(--muted\);/, "szary tekst z tokenu o sprawdzonym kontraście");
  const motionAt = css.indexOf("@media (prefers-reduced-motion: no-preference)");
  assert.match(css.slice(motionAt), /\.starter-card \{\s*opacity: 0;\s*animation: starter-in 0\.45s ease forwards;\s*animation-delay: calc\(var\(--i\) \* 90ms\);/);
  assert.ok(!/starter-in 0/.test(css.slice(0, motionAt)), "poza blokiem ruchu brak animacji kart");
});

test("pole wiadomości: Enter wysyła, Shift+Enter dodaje linijkę, w trakcie pracy agenta Enter nie wysyła", () => {
  const chat = read("app/chat.tsx");
  assert.match(chat, /e\.key !== "Enter" \|\| e\.shiftKey \|\| e\.nativeEvent\.isComposing\) return;/);
  assert.match(chat, /if \(!isBusy\) e\.currentTarget\.form\?\.requestSubmit\(\);/);
});
