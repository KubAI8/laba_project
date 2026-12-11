import { EXAMPLE_PROMPT } from "./landing.ts";

// Holo-karty w pustej rozmowie (NEXUS 2100): przykładowe polecenia ze świata firmy. Kliknięcie WSTAWIA tekst do pola wiadomości
// (niczego nie wysyła), więc można go poprawić przed wysłaniem. Znaki to sigile (nie emoji), jak w reszcie interfejsu.
// Pierwsza karta (featured, na całą szerokość) to przykładowe pytanie produktu „Plan Tygodnia” — to samo, które „pisze się” na stronie
// powitalnej (lib/landing.ts, PRODUKT.md). Pozostałe zostają bez zmian.
export type StarterCard = { id: string; sigil: string; title: string; prompt: string; hint?: string; featured?: boolean };

export const STARTER_CARDS: StarterCard[] = [
  { id: "plan-tygodnia", sigil: "▦", title: "Plan tygodnia", prompt: EXAMPLE_PROMPT, featured: true },
  { id: "cennik", sigil: "▤", title: "Cennik", prompt: "Ile kosztuje 6 konsultacji indywidualnych?" },
  { id: "promocje", sigil: "❖", title: "Promocje", prompt: "Jakie promocje i zachęty macie teraz?" },
  { id: "zasady", sigil: "◈", title: "Zasady", prompt: "Jaki jest regulamin zwrotów?" },
  {
    id: "obraz",
    sigil: "▣",
    title: "Obraz",
    prompt: "Logo firmy: jasna gwiazda nad otwartym notesem",
    hint: "potem „+” → Wygeneruj obraz",
  },
];
