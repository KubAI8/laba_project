import { EXAMPLE_PROMPT } from "./landing.ts";

// Holo-karty w pustej rozmowie (NEXUS 2100): przykładowe polecenia „Plan Tygodnia”. Kliknięcie WSTAWIA tekst do pola wiadomości
// (niczego nie wysyła), więc można go poprawić przed wysłaniem. Znaki to sigile (nie emoji), jak w reszcie interfejsu.
// Pierwsza karta (featured, na całą szerokość) to przykładowe pytanie z PRODUKT.md — to samo, które „pisze się” na stronie powitalnej.
// Każda karta trafia w coś, co agent naprawdę robi: plan z listy, pamięć (zapiszProfil), święta (swietaWKraju), notatki.
export type StarterCard = { id: string; sigil: string; title: string; prompt: string; hint?: string; featured?: boolean };

export const STARTER_CARDS: StarterCard[] = [
  { id: "plan-tygodnia", sigil: "▦", title: "Plan tygodnia", prompt: EXAMPLE_PROMPT, featured: true },
  {
    id: "lista",
    sigil: "▤",
    title: "Lista zadań",
    prompt:
      "Wolne mam wtorek i czwartek wieczorem. Zadania: rozdział 3 pracy, mail do promotora, kurs SQL lekcja 4 i 5, prezentacja na piątek, rachunki, porządek w notatkach, zakupy.",
  },
  { id: "pamiec", sigil: "◍", title: "Godziny pracy", prompt: "Pracuję od 9 do 17, a w środy mam zajęcia od 18 do 20. Zapamiętaj to." },
  { id: "swieta", sigil: "◈", title: "Wolne dni", prompt: "Czy w przyszłym tygodniu wypada jakieś święto?" },
  { id: "notatka", sigil: "▣", title: "Zapisz plan", prompt: "Zapisz ten plan w notatkach.", hint: "po ułożeniu planu" },
];
