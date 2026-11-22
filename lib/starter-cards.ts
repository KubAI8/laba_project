// Holo-karty w pustej rozmowie (NEXUS 2100): przykładowe polecenia ze świata Studio Nova. Kliknięcie WSTAWIA tekst do pola wiadomości
// (niczego nie wysyła), więc można go poprawić przed wysłaniem. Znaki to sigile (nie emoji), jak w reszcie interfejsu.
export type StarterCard = { id: string; sigil: string; title: string; prompt: string; hint?: string };

export const STARTER_CARDS: StarterCard[] = [
  { id: "cennik", sigil: "▤", title: "Cennik", prompt: "Ile kosztuje 6 konsultacji indywidualnych?" },
  { id: "promocje", sigil: "❖", title: "Promocje", prompt: "Jakie promocje i zachęty macie teraz?" },
  { id: "zasady", sigil: "◈", title: "Zasady", prompt: "Jaki jest regulamin zwrotów w Studio Nova?" },
  {
    id: "obraz",
    sigil: "▣",
    title: "Obraz",
    prompt: "Logo Studio Nova: jasna gwiazda nad otwartym notesem",
    hint: "potem „+” → Wygeneruj obraz",
  },
];
