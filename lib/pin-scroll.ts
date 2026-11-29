// Przewijanie czatu „pytanie na górze” (NEXUS 2100): po wysłaniu wiadomości nowe pytanie staje u góry okna rozmowy, a odpowiedź pisze
// się pod nim w dół — nowa wymiana nie miesza się ze starą odpowiedzią (która zostaje nad pytaniem, do przewinięcia). Okno NIE
// przewija się samo podczas odpowiedzi; gdy treść wychodzi poza widok, jest przycisk „↓ Najnowsze”. Czyste obliczenia (bez DOM).

// Odstęp między górną krawędzią okna a przypiętym pytaniem (px).
export const PIN_MARGIN = 6;
// Tyle px od dołu to jeszcze „przy dole” (jak w dotychczasowym przyklejaniu do końca).
export const NEAR_BOTTOM_PX = 80;

// Plan przypięcia: dokąd przewinąć (pytanie przy górnej krawędzi) i jak wysoki ma być „odstęp” na końcu listy, żeby w ogóle dało
// się tak przewinąć, gdy treści pod pytaniem jest jeszcze mało. Odstęp kurczy się wraz z rosnącą odpowiedzią i znika, gdy jest
// dłuższa niż okno. `pinnedOffsetTop` = odległość góry pytania od początku treści, `contentHeight` = wysokość treści BEZ odstępu.
export function pinPlan(pinnedOffsetTop: number, viewportHeight: number, contentHeight: number): { scrollTop: number; spacer: number } {
  const scrollTop = Math.max(0, pinnedOffsetTop - PIN_MARGIN);
  return { scrollTop, spacer: Math.max(0, scrollTop + viewportHeight - contentHeight) };
}

export const distanceFromBottom = (scrollHeight: number, scrollTop: number, clientHeight: number): number => scrollHeight - scrollTop - clientHeight;

export type ScrollState = { pinned: boolean; stick: boolean; moreBelow: boolean };

// Stan po przewinięciu (ręcznym albo po zmianie treści):
//  - odstęp jeszcze jest (< 1 px = brak): przypięcie trwa, nawet gdy okno stoi „przy dole” — to właśnie pozycja przypięcia;
//  - odstępu nie ma (odpowiedź dłuższa niż okno): użytkownik, który sam dojedzie do końca, wznawia podążanie za tekstem (pinned → false),
//    a dopóki jest wyżej, pokazujemy „↓ Najnowsze”.
export function scrollState({ pinned, spacer, distance }: { pinned: boolean; spacer: number; distance: number }): ScrollState {
  const nearBottom = distance < NEAR_BOTTOM_PX;
  const noSpacer = spacer < 1;
  const resumed = pinned && noSpacer && nearBottom;
  const stillPinned = pinned && !resumed;
  return { pinned: stillPinned, stick: nearBottom, moreBelow: stillPinned && noSpacer && !nearBottom };
}
