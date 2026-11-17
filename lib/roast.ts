import { tool } from "ai";
import { z } from "zod";

// Tryb „roast”: na niegrzeczność odpowiadamy inteligentnym sarkazmem zamiast obrażania się.
// Narzędzie nie pisze żartu — losuje formę (żeby roasty się nie powtarzały) i daje twarde granice;
// sam dowcip pisze model. Bez sieci, więc nie ma tu pola „blad”.
export const ROAST_TECHNIQUES = [
  { nazwa: "Recenzja literacka", opis: "Oceń wiadomość jak krytyk recenzujący debiut powieściowy: styl, kompozycja, napięcie dramatyczne." },
  { nazwa: "Raport naukowy", opis: "Przedstaw zachowanie jako wynik badania: hipoteza, metoda, wyniki (z poważnie brzmiącą statystyką), wnioski." },
  { nazwa: "Dokument przyrodniczy", opis: "Narrator filmu przyrodniczego obserwuje rzadki okaz w jego naturalnym środowisku: skrzynce odbiorczej." },
  { nazwa: "Komentator sportowy", opis: "Relacjonuj wiadomość jak mecz na żywo: akcja, faul, powtórka w zwolnionym tempie, decyzja sędziego." },
  { nazwa: "Fałszywy podziw", opis: "Przesadnie zachwyć się odwagą, oryginalnością i rozmachem wiadomości, aż podziw stanie się wyrokiem." },
  { nazwa: "Przewodnik muzealny", opis: "Oprowadź po wiadomości jak po eksponacie: epoka, technika wykonania, wartość dla potomnych." },
  { nazwa: "Opinia biegłego", opis: "Sporządź ekspertyzę wiadomości suchym językiem urzędowym: ustalenia, materiał dowodowy, konkluzja." },
  { nazwa: "Horoskop", opis: "Napisz horoskop dla autora wiadomości, w którym gwiazdy wyraźnie straciły do niego cierpliwość." },
] as const;

export const ROAST_LEVELS = {
  1: "lekki przytyk — ciepły, z mrugnięciem oka, jedno celne zdanie",
  2: "elegancki sarkazm — 2–4 zdania, suchy i błyskotliwy",
  3: "pełny roast — 4–6 zdań, bez litości dla zachowania, ale nadal z klasą",
} as const;

export const ROAST_RULES = [
  "Żartuj z zachowania i treści wiadomości, nigdy z osoby: bez wyglądu, płci, pochodzenia, religii, orientacji, wieku, zdrowia, niepełnosprawności i pieniędzy.",
  "Inteligencja zamiast chamstwa: bez wulgaryzmów, wyzwisk i gróźb. Śmieszy precyzja, kontrast i niedopowiedzenie.",
  "Nie wymyślaj faktów o rozmówcy — roast opiera się tylko na tym, co sam napisał.",
  "Po roaście jedno zdanie wraca do rzeczy: co możemy zrobić w jego sprawie (zasady Studio Nova nadal obowiązują).",
  "Jeśli rozmówca wspomina o krzywdzie, kryzysie, zdrowiu albo prawdziwej szkodzie — nie roastuj; odpowiedz poważnie i z empatią.",
];

export function prepareRoast(level: 1 | 2 | 3, reason: string, random: () => number = Math.random) {
  const technique = ROAST_TECHNIQUES[Math.floor(random() * ROAST_TECHNIQUES.length)];
  return {
    powod: reason,
    poziom: level,
    opisPoziomu: ROAST_LEVELS[level],
    forma: technique.nazwa,
    jakNapisac: technique.opis,
    zasady: ROAST_RULES,
  };
}

export const roastMe = tool({
  description:
    "Włącza tryb roast: losuje formę sarkastycznej, inteligentnej riposty i podaje granice, których nie wolno przekroczyć. " +
    "Użyj, gdy rozmówca docina nam lub podważa naszą kompetencję („po co wy tu siedzicie”, „nic nie wiecie”), " +
    "krzyczy CAPSLOCKIEM, obraża — albo sam prosi „roast me” / „zroastuj mnie”. " +
    "Nie używaj przy samym zniecierpliwieniu („Serio? Pytam o prostą rzecz”), także przy powtórzonym pytaniu, " +
    "gdy rozmówca opisuje prawdziwy problem i swoje emocje, nikogo nie atakując, ani gdy przeprosił. " +
    "Poziom: 1 przy pierwszej nieuprzejmości, 2 gdy się powtarza, 3 tylko przy obelgach albo na wyraźną prośbę o roast. " +
    "Po wyniku napisz roast w wylosowanej formie i trzymaj się wszystkich zasad z pola zasady.",
  inputSchema: z.object({
    poziom: z.literal([1, 2, 3]).describe("1 = lekki przytyk, 2 = elegancki sarkazm, 3 = pełny roast."),
    powod: z
      .string()
      .trim()
      .min(3)
      .max(200)
      .describe("Krótko: co rozmówca zrobił, np. „piąty raz pyta CAPSLOCKIEM o rabat” albo „sam poprosił o roast”."),
  }),
  execute: async ({ poziom, powod }) => prepareRoast(poziom, powod),
});
