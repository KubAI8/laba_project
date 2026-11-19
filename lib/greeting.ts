// Powitanie na początku nowej rozmowy: po imieniu, jeśli profil je ma; bez imienia pyta, jak się zwracać.
// Powstaje w aplikacji (nie w modelu), więc jest natychmiastowe i nic nie kosztuje.
const HINT = "Napisz pytanie, dodaj zdjęcie dokumentu albo opisz obraz do wygenerowania.";

export function greetingText(name: string | null): string {
  return name
    ? `Cześć, ${name}! Agent gotowy, kawa też. ${HINT}`
    : `Cześć! Agent gotowy, kawa też. Jak mam się do Ciebie zwracać? ${HINT}`;
}
