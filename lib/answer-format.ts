// Odpowiedź agenta jako „raport systemu” (NEXUS 2100). Agent pisze w formacie z kursu:
//   Kategoria: sales
//   Szkic: treść dla klienta
//   Do sprawdzenia: co zweryfikować; needs_review = true
// Tu rozkładamy ten tekst na części do wyświetlenia: kategoria jako znacznik, szkic jako zwykły tekst (bez etykiety),
// „Do sprawdzenia” jako linia statusu z sygnałem needs_review. Zapisany tekst i format odpowiedzi się nie zmieniają.
// Działa też na niepełnym tekście w trakcie pisania, a tekst bez tych pól zostaje zwykłym tekstem.

export type AnswerLine = { kind: "text" | "source"; text: string };
export type AnswerReview = { note: string | null; needsReview: boolean | null };
export type ParsedAnswer = { category: string | null; lines: AnswerLine[]; review: AnswerReview | null };

// Etykiety mogą przyjść z ozdobnikami markdown („**Kategoria:**”) — ignorujemy je.
const label = (name: string) => new RegExp(`^\\s*\\**\\s*${name}\\s*\\**\\s*:\\s*\\**\\s*`, "i");
const CATEGORY = label("Kategoria");
const DRAFT = label("Szkic");
const REVIEW = label("Do sprawdzenia");
// Linia źródła: „◈ Źródło:” (obecny zapis) albo „\u{1F4CE} Źródło:” (spinacz — z rozmów zapisanych przed zmianą sigili).
const SOURCE = /^\s*(?:◈|\u{1F4CE})\s*Źródło\s*:/iu;
const NEEDS_REVIEW = /[;,]?\s*needs_review\s*=\s*(true|false)\s*\.?/i;

export function parseReview(raw: string): AnswerReview {
  const flag = raw.match(NEEDS_REVIEW);
  const note = raw
    .replace(NEEDS_REVIEW, "")
    .trim()
    .replace(/[;,.\s]+$/, "");
  return {
    note: note === "" || /^brak$/i.test(note) ? null : note,
    needsReview: flag ? flag[1].toLowerCase() === "true" : null,
  };
}

export function parseAnswer(text: string): ParsedAnswer {
  let category: string | null = null;
  let review: AnswerReview | null = null;
  const lines: AnswerLine[] = [];
  for (const line of text.split("\n")) {
    if (category === null && CATEGORY.test(line)) {
      category = line.replace(CATEGORY, "").replace(/\**\s*$/, "").trim() || null;
    } else if (review === null && REVIEW.test(line)) {
      review = parseReview(line.replace(REVIEW, ""));
    } else if (DRAFT.test(line)) {
      lines.push({ kind: "text", text: line.replace(DRAFT, "") });
    } else {
      lines.push({ kind: SOURCE.test(line) ? "source" : "text", text: line });
    }
  }
  // Puste linie na początku i końcu zostają po wyjętych polach — nie robią pustych wierszy w dymku.
  while (lines.length > 0 && lines[0].text.trim() === "") lines.shift();
  while (lines.length > 0 && lines.at(-1)!.text.trim() === "") lines.pop();
  return { category, lines, review };
}

// *didaskalia* → kursywa „na boku”, **pogrubienie** → pogrubienie; reszta to zwykły tekst.
export type InlineSegment = { kind: "plain" | "aside" | "bold"; text: string };

export function splitInline(text: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  const pattern = /\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) segments.push({ kind: "plain", text: text.slice(last, match.index) });
    segments.push(match[1] !== undefined ? { kind: "bold", text: match[1] } : { kind: "aside", text: match[2] });
    last = match.index + match[0].length;
  }
  if (last < text.length) segments.push({ kind: "plain", text: text.slice(last) });
  return segments;
}
