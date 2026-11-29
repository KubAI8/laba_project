// Przewijanie „pytanie na górze”: plan przypięcia, reakcja na przewinięcie i podpięcie w czacie.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { NEAR_BOTTOM_PX, PIN_MARGIN, distanceFromBottom, pinPlan, scrollState } from "../lib/pin-scroll.ts";

test("plan przypięcia: pytanie przy górnej krawędzi z małym odstępem, a odstęp dopełnia treść do pełnego okna", () => {
  // Okno 500 px, treść do końca pytania i krótkiej odpowiedzi ma 900 px, pytanie zaczyna się na 700 px.
  assert.deepEqual(pinPlan(700, 500, 900), { scrollTop: 700 - PIN_MARGIN, spacer: 700 - PIN_MARGIN + 500 - 900 });
  // Odpowiedź rośnie (treść 1100): odstęp się kurczy.
  assert.equal(pinPlan(700, 500, 1100).spacer, 700 - PIN_MARGIN + 500 - 1100);
  // Odpowiedź wypełniła okno (treść ≥ pytanie + okno): odstępu nie ma i nie jest ujemny.
  assert.equal(pinPlan(700, 500, 1300).spacer, 0);
  assert.equal(pinPlan(700, 500, 5000).spacer, 0);
});

test("plan przypięcia: pytanie na samym początku treści nie przewija w ujemne, a bez treści nie robi odstępu większego niż okno", () => {
  assert.equal(pinPlan(0, 500, 300).scrollTop, 0);
  assert.equal(pinPlan(2, 500, 300).scrollTop, 0);
  assert.equal(pinPlan(0, 500, 300).spacer, 200, "pytanie 300 px treści + odstęp 200 = jedno okno");
});

test("odstęp + treść daje dokładnie tyle, ile trzeba, żeby przewinąć do pytania (maksymalne przewinięcie = pozycja przypięcia)", () => {
  for (const [offset, viewport, content] of [[700, 500, 900], [320, 640, 400], [1500, 480, 1520]]) {
    const { scrollTop, spacer } = pinPlan(offset, viewport, content);
    const maxScroll = content + spacer - viewport;
    if (spacer > 0) assert.equal(maxScroll, scrollTop, `okno ${viewport}, treść ${content}`);
    else assert.ok(maxScroll >= scrollTop);
  }
});

test("odległość od dołu", () => {
  assert.equal(distanceFromBottom(1000, 500, 500), 0);
  assert.equal(distanceFromBottom(1000, 200, 500), 300);
});

test("przewinięcie przy przypiętym pytaniu: dopóki jest odstęp, przypięcie trwa (to jest pozycja „przy dole”), bez przycisku", () => {
  assert.deepEqual(scrollState({ pinned: true, spacer: 120, distance: 0 }), { pinned: true, stick: true, moreBelow: false });
  assert.deepEqual(scrollState({ pinned: true, spacer: 120, distance: 400 }), { pinned: true, stick: false, moreBelow: false });
});

test("odpowiedź dłuższa niż okno: wyżej jest przycisk „↓ Najnowsze”, a użytkownik, który sam dojedzie do końca, wznawia podążanie", () => {
  assert.deepEqual(scrollState({ pinned: true, spacer: 0, distance: 600 }), { pinned: true, stick: false, moreBelow: true });
  assert.deepEqual(scrollState({ pinned: true, spacer: 0, distance: NEAR_BOTTOM_PX + 1 }), { pinned: true, stick: false, moreBelow: true });
  assert.deepEqual(scrollState({ pinned: true, spacer: 0, distance: NEAR_BOTTOM_PX - 1 }), { pinned: false, stick: true, moreBelow: false });
  assert.deepEqual(scrollState({ pinned: true, spacer: 0.4, distance: 0 }), { pinned: false, stick: true, moreBelow: false }, "ułamek piksela to brak odstępu");
});

test("bez przypięcia (rozmowa wczytana z bazy, praca w tle) działa jak dotąd: przyklejanie do końca, gdy jest się przy dole", () => {
  assert.deepEqual(scrollState({ pinned: false, spacer: 0, distance: 10 }), { pinned: false, stick: true, moreBelow: false });
  assert.deepEqual(scrollState({ pinned: false, spacer: 0, distance: 500 }), { pinned: false, stick: false, moreBelow: false });
});

test("czat: nowe pytanie jest przypinane tylko, gdy pojawia się po wczytaniu; wczytana rozmowa nie jest „nowa”", () => {
  const chat = read("app/chat.tsx");
  assert.match(chat, /if \(seenUserIdRef\.current === undefined\) seenUserIdRef\.current = lastUserId;\s*else if \(lastUserId !== null && lastUserId !== seenUserIdRef\.current\) \{\s*seenUserIdRef\.current = lastUserId;\s*pinnedIdRef\.current = lastUserId;\s*justPinned = true;/);
  assert.match(chat, /const plan = pinPlan\(pinned\.offsetTop, box\.clientHeight, box\.scrollHeight - spacer\.offsetHeight\);/, "offsetTop, bo wiadomość w chwili pojawienia się jest w animacji z przesunięciem");
  assert.match(chat, /spacer\.style\.height = `\$\{plan\.spacer\}px`;/);
  assert.match(chat, /if \(justPinned\) box\.scrollTo\(\{ top: plan\.scrollTop, behavior: motionDisabled\(\) \? "auto" : "smooth" \}\);/, "bez ruchu skok zamiast płynnego przewijania");
  assert.match(chat, /else \{\s*pinnedIdRef\.current = null;\s*if \(spacer\) spacer\.style\.height = "0px";\s*if \(stickToBottomRef\.current\) box\.scrollTop = box\.scrollHeight;/, "bez przypięcia: przyklejanie do końca jak dotąd");
});

test("czat: przycisk „↓ Najnowsze” kończy przypięcie i przewija na koniec; znaczniki wiadomości i odstęp są w liście", () => {
  const chat = read("app/chat.tsx");
  assert.match(chat, /function scrollToLatest\(\) \{[\s\S]*pinnedIdRef\.current = null;\s*stickToBottomRef\.current = true;\s*setMoreBelow\(false\);\s*box\.scrollTo\(\{ top: box\.scrollHeight/);
  assert.match(chat, /\{moreBelow && \(\s*<div className="chat-more">\s*<button type="button" className="btn btn-ghost btn-small" onClick=\{scrollToLatest\}>\s*↓ Najnowsze/);
  assert.match(chat, /<div ref=\{spacerRef\} className="chat-spacer" aria-hidden="true" \/>/);
  assert.match(chat, /data-message-id=\{message\.id\}/);
  assert.match(chat, /onScroll=\{\(e\) => applyScrollState\(e\.currentTarget\)\}/);
});

test("style: okno jest punktem odniesienia dla offsetTop, kontener przycisku ma zerową wysokość i nie zajmuje miejsca w liście", () => {
  const css = read("app/nexus.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\n\.chat-box \{\s*position: relative;\s*\}/);
  assert.match(css, /\.chat-more \{[^}]*position: sticky;[^}]*bottom: 10px;[^}]*height: 0;/);
  assert.match(css, /\.chat-more \.btn \{[^}]*position: absolute;[^}]*bottom: 0;/);
  assert.ok(!/\.chat-box::(before|after)/.test(css), "okno rozmowy dalej bez pseudoelementów (przewijałyby się z treścią)");
});

test("ruch wyłączony: helper sprawdza system i ustawienie strony", () => {
  assert.match(read("lib/motion.ts"), /export function motionDisabled\(\): boolean \{\s*return window\.matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches \|\| document\.documentElement\.dataset\.motion === "off";/);
});
