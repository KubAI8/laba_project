// Powitanie na początku nowej rozmowy: po imieniu, jeśli profil je ma; bez imienia pyta, jak się zwracać.
// Powstaje w aplikacji (nie w modelu), więc jest natychmiastowe i nic nie kosztuje.
const HINT = "Wklej zadania na ten tydzień jednym ciągiem i napisz, które wieczory masz wolne.";

export function greetingText(name: string | null): string {
  return name
    ? `Cześć, ${name}. ${HINT}`
    : `Cześć. Jak mam się do Ciebie zwracać? ${HINT}`;
}
