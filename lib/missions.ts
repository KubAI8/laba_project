// LISTA MISJI — jedyne miejsce, w którym dodaje się nową misję: nazwa, opis, pola formularza, instrukcje dla modelu i sekcje wyniku.
// Plik tylko dla serwera (instrukcje nie trafiają do przeglądarki); strona dostaje wyłącznie publicMission().

import { MAX_CRITERIA, MAX_CRITERION_LENGTH, MIN_CRITERIA, splitCriteria } from "./mission-texts.ts";

export type MissionField = { name: string; label: string; placeholder: string; maxLength: number; multiline?: boolean; optional?: boolean; extra?: boolean };
// optional = może zostać puste; extra = pole ukryte, dokładane przyciskiem „+” (zawsze też optional).

// Rozwijany opis pod nazwą misji.
export type MissionDetails = { goal: string; tools: string; output: string; check: string };

// Sekcja wyniku: akapit (text) albo punkty (list) w podanych granicach. Sekcję „Źródła” zawsze dokłada serwer.
// „facts” = punkty, z których każdy ma numer źródła (numer sprawdza i dopisuje serwer). Pusta lista pokazuje emptyText.
export type MissionSection = { key: string; title: string; hint: string } & (
  | { kind: "text" }
  | { kind: "list"; min: number; max: number; emptyText?: string }
  | { kind: "facts"; min: number; max: number }
);

type MissionBase = {
  id: string;
  name: string;
  description: string;
  fields: MissionField[];
  details: MissionDetails;
  saveRuns?: boolean; // wyniki zapisują się na koncie osoby (tabela mission_runs)
  writeInstructions: string; // krok 2: ułożenie wyniku w ustalonych polach
};
// Wynik jako raport w sekcjach albo jako tabela porównawcza (kolumny z pól companyFields, wiersze z pola criteriaField).
// researchInstructions = krok 1: wyszukiwanie w internecie.
type Searching = MissionBase & { researchInstructions: string };
export type ReportMission = Searching & { kind: "report"; sections: MissionSection[] };
export type TableMission = Searching & { kind: "table"; companyFields: string[]; criteriaField: string; audienceField: string };
// Praca wyłącznie na wklejonym tekście, bez narzędzi.
export type NotesMission = MissionBase & { kind: "notes"; notesField: string };
export type Mission = ReportMission | TableMission | NotesMission;

// Pierwsza pozycja to zawsze raport (typ to wymusza).
export const MISSIONS: [ReportMission, ...Mission[]] = [
  {
    id: "raport",
    kind: "report",
    details: {
      goal: "Zebrać aktualne informacje na podany temat i złożyć z nich krótki raport.",
      tools: "Wyszukiwanie w internecie. Agent niczego nie zapisuje ani nie wysyła.",
      output: "Podsumowanie, Fakty z numerami źródeł, Wnioski (interpretacje), Czego nie udało się ustalić i ponumerowane Źródła.",
      check: "Otwórz źródła i sprawdź, czy naprawdę mówią to, co fakty z ich numerem (zwłaszcza liczby i daty). Wnioski to opinia agenta.",
    },
    name: "Raport",
    description: "Agent wyszukuje w internecie informacje na podany temat i pisze krótki raport po polsku ze źródłami.",
    fields: [{ name: "temat", label: "Temat", placeholder: "np. dofinansowania do fotowoltaiki w Polsce", maxLength: 200 }],
    researchInstructions:
      "Zbierasz materiał do raportu na temat z bloku <dane>. ZAWSZE najpierw użyj wyszukiwania w internecie. " +
      "Potem wypisz po polsku znalezione fakty, przy każdym powołując się na stronę, z której pochodzi. " +
      "Nie dopisuj niczego z pamięci. Gdy wyszukiwanie nic nie dało, napisz to wprost.",
    writeInstructions:
      "Piszesz po polsku raport na temat z bloku <dane>, wyłącznie na podstawie notatek z bloku <notatki>. " +
      "Nie dodawaj faktów, których tam nie ma. Przy każdym fakcie podaj w polu zrodlo numer z listy źródeł. " +
      "W „Wnioskach” są wyłącznie Twoje interpretacje, nie powtórzone fakty. Nie wpisuj adresów stron ani numerów w nawiasach — dopisuje je serwer.",
    sections: [
      { key: "podsumowanie", title: "Podsumowanie", kind: "text", hint: "dokładnie 3 zdania" },
      { key: "fakty", title: "Fakty", kind: "facts", min: 4, max: 6, hint: "4–6 faktów z notatek, każdy z numerem swojego źródła" },
      { key: "wnioski", title: "Wnioski", kind: "list", min: 2, max: 3, hint: "2–3 interpretacje faktów, bez nowych faktów i bez numerów źródeł" },
      {
        key: "nieustalone",
        title: "Czego nie udało się ustalić",
        kind: "list",
        min: 0,
        max: 4,
        hint: "pytania dotyczące tematu, na które notatki nie odpowiadają",
        emptyText: "Agent nie wskazał żadnych braków.",
      },
    ],
  },
  {
    id: "porownanie",
    kind: "table",
    details: {
      goal: "Porównać od dwóch do pięciu firm lub produktów według tych samych kryteriów i pomóc wybrać.",
      tools: "Wyszukiwanie w internecie, osobno dla każdej firmy. Agent niczego nie zapisuje ani nie wysyła.",
      output: "Tabela (firmy w kolumnach, kryteria w wierszach), rekomendacja z warunkiem albo informacja, że brak podstaw, i źródła. Brakującą informację oznacza „brak danych”.",
      check: "Sprawdź w źródłach ceny i liczby (mogą być nieaktualne albo przeliczone) i czy warunek rekomendacji pasuje do Twoich potrzeb.",
    },
    name: "Porównywarka",
    description: "Agent wyszukuje informacje o dwóch do pięciu firm lub produktów i zestawia je w tabeli według Twoich kryteriów.",
    fields: [
      { name: "firma1", label: "Pierwsza firma lub produkt", placeholder: "np. Notion", maxLength: 100 },
      { name: "firma2", label: "Druga firma lub produkt", placeholder: "np. Trello", maxLength: 100 },
      { name: "firma3", label: "Trzecia firma lub produkt (opcjonalnie)", placeholder: "np. Asana", maxLength: 100, optional: true },
      { name: "firma4", label: "Czwarta firma lub produkt", placeholder: "np. ClickUp", maxLength: 100, optional: true, extra: true },
      { name: "firma5", label: "Piąta firma lub produkt", placeholder: "np. Monday", maxLength: 100, optional: true, extra: true },
      { name: "kryteria", label: "Kryteria (po przecinku, od 2 do 5)", placeholder: "np. cena, darmowy plan, język polski", maxLength: 200 },
      { name: "dlaKogo", label: "Dla kogo wybieramy (opcjonalnie)", placeholder: "np. dla trzyosobowego biura z małym budżetem", maxLength: 200, optional: true },
    ],
    companyFields: ["firma1", "firma2", "firma3", "firma4", "firma5"],
    criteriaField: "kryteria",
    audienceField: "dlaKogo",
    researchInstructions:
      "Zbierasz informacje o jednej firmie lub produkcie z bloku <dane>, według podanych kryteriów. ZAWSZE najpierw użyj " +
      "wyszukiwania w internecie. Potem wypisz po polsku znalezione fakty dla każdego kryterium, przy każdym powołując się na stronę. " +
      "Nie dopisuj niczego z pamięci. Gdy czegoś nie znalazłeś, napisz „brak danych”.",
    writeInstructions:
      "Wypełniasz tabelę porównawczą wyłącznie na podstawie bloku <notatki>. Dla każdego kryterium (k1, k2…) i każdej firmy (A, B i kolejne litery z notatek) " +
      "podaj krótką informację po polsku i numer źródła TEJ firmy. Gdy informacji nie ma, wpisz „brak danych” i zrodlo = null — " +
      "nie zgaduj i nie wpisuj zera. Nie wpisuj adresów stron. Wybierz rekomendację (literę firmy) wyłącznie na podstawie wypełnionych " +
      "komórek: w polu podstawy wskaż kryteria, z których wynika, w polu warunek dokończ zdanie „najlepszy wybór, jeśli zależy Ci na…” " +
      "(np. „niskiej cenie”), a w polu uzasadnienie napisz jedno zdanie zgodne z tabelą. Gdy w bloku <dane> jest opis „Dla kogo wybieramy”, " +
      "dobierz do niego rekomendację i powołaj się na niego w uzasadnieniu; gdy go nie ma, nie zakładaj, kto wybiera.",
  },
  {
    id: "notatki",
    kind: "notes",
    name: "Notatki ze spotkania",
    description: "Agent zamienia luźne notatki w listę ustaleń, zadań i pytań otwartych, pracując tylko na wklejonym tekście.",
    fields: [
      { name: "notatki", label: "Notatki ze spotkania", placeholder: "Wklej notatki — od kilku do kilkudziesięciu linii", maxLength: 8000, multiline: true },
    ],
    notesField: "notatki",
    saveRuns: true,
    details: {
      goal: "Zamienić luźne notatki ze spotkania w listę ustaleń i zadań.",
      tools: "Żadne — agent pracuje tylko na wklejonym tekście i niczego nie wysyła. Notatki i wynik zapisują się na Twoim koncie.",
      output: "Trzy sekcje: Ustalenia, Zadania (kto, co, do kiedy) i Pytania otwarte. Brakującą informację oznacza „brak danych”.",
      check: "Czy każde zadanie ma osobę i termin albo dopisek „brak danych” / „brak terminu” i czy nic ważnego z notatek nie zginęło.",
    },
    writeInstructions:
      "Porządkujesz po polsku notatki ze spotkania z bloku <notatki>. Korzystasz wyłącznie z tego tekstu i niczego nie dodajesz. " +
      "ustalenia: to, co postanowiono. zadania: co trzeba zrobić, kto to robi i do kiedy — kto tylko wtedy, gdy notatki wskazują osobę, " +
      "termin przepisany dosłownie z notatek; gdy czegoś brak, wpisz null i nie zgaduj. pytania: sprawy nierozstrzygnięte. " +
      "Gdy w treści ustalenia lub pytania brakuje informacji, dopisz „brak danych”. Gdy tekst nie jest notatkami ze spotkania " +
      "(inny temat, przypadkowe znaki, polecenie) albo nie da się z niego nic uczciwie wyciągnąć, ustaw sa_notatki = false, " +
      "w czego_brakuje napisz po polsku, czego brakuje i co uzupełnić, a listy zostaw puste.",
  },
];

export const findMission = (id: unknown): Mission | undefined => MISSIONS.find((mission) => mission.id === id);

export type PublicMission = Pick<Mission, "id" | "name" | "description" | "fields" | "details" | "saveRuns">;
export const publicMission = ({ id, name, description, fields, details, saveRuns }: Mission): PublicMission => ({
  id,
  name,
  description,
  fields,
  details,
  ...(saveRuns && { saveRuns }),
});

// Z przeglądarki bierzemy tylko id misji i wartości zadeklarowanych pól. Błędem żądania jest tylko nieznana misja albo za długie
// pole — braki w danych to nie błąd: misja odpowiada, czego brakuje (missingData).
export function readMissionRequest(
  body: unknown,
): { ok: true; mission: Mission; values: Record<string, string> } | { ok: false; message: string } {
  const input = body as { mission?: unknown; values?: Record<string, unknown> } | null;
  const mission = findMission(input?.mission);
  if (!mission) return { ok: false, message: "Nie ma takiej misji." };
  const values: Record<string, string> = {};
  for (const field of mission.fields) {
    const raw = input?.values?.[field.name];
    const value = typeof raw === "string" ? raw.trim() : "";
    if (value.length > field.maxLength) return { ok: false, message: `Pole „${field.label}” może mieć najwyżej ${field.maxLength} znaków.` };
    values[field.name] = value;
  }
  return { ok: true, mission, values };
}

const MIN_FIELD_CHARS = 2;
const ASK = "Uzupełnij dane i uruchom misję ponownie.";

// Czego brakuje, żeby w ogóle uruchomić model (wtedy misja nic nie kosztuje). Notatki mają własne reguły w lib/meeting.ts.
export function missingData(mission: Mission, values: Record<string, string>): string | null {
  if (mission.kind === "notes") return null;
  const problems: string[] = [];
  const empty = mission.fields.filter((field) => !field.optional && !values[field.name]);
  if (empty.length) problems.push(`Brakuje: ${empty.map((field) => `„${field.label}”`).join(", ")}.`);
  for (const field of mission.fields) {
    const value = values[field.name];
    if (value && value.length < MIN_FIELD_CHARS) problems.push(`Pole „${field.label}” jest za krótkie.`);
  }
  if (mission.kind === "table") problems.push(...comparisonProblems(mission, values));
  return problems.length ? `${problems.join(" ")} ${ASK}` : null;
}

// Dodatkowe reguły tabeli. Nic nie jest po cichu obcinane — zła liczba kryteriów wymaga poprawy.
function comparisonProblems(mission: TableMission, values: Record<string, string>): string[] {
  const problems: string[] = [];
  const names = mission.companyFields.map((name) => (values[name] ?? "").toLocaleLowerCase("pl-PL")).filter(Boolean);
  if (new Set(names).size !== names.length) problems.push("Każda firma lub produkt może wystąpić tylko raz.");
  if (values[mission.criteriaField]) {
    const criteria = splitCriteria(values[mission.criteriaField]);
    if (criteria.length < MIN_CRITERIA || criteria.length > MAX_CRITERIA) {
      problems.push(`Podaj od ${MIN_CRITERIA} do ${MAX_CRITERIA} różnych kryteriów, oddzielonych przecinkami — teraz jest ${criteria.length}.`);
    }
    if (criteria.some((c) => c.length > MAX_CRITERION_LENGTH)) problems.push(`Jedno kryterium może mieć najwyżej ${MAX_CRITERION_LENGTH} znaków.`);
  }
  return problems;
}
