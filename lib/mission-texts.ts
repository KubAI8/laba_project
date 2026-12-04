import type { MissionReport } from "./run-mission.ts";
// Napisy misji wspólne dla serwera i przeglądarki (bez zależności).
export const NO_SOURCES_TEXT =
  "Wyszukiwanie w internecie nie zwróciło żadnych stron, więc raportu nie ma z czego napisać. Spróbuj inaczej sformułować temat.";

export const NO_SOURCES_TABLE_TEXT =
  "Wyszukiwanie w internecie nie zwróciło żadnych stron, więc w tabeli nie ma danych. Spróbuj inaczej wpisać nazwy.";

export const MIN_CRITERIA = 2;
export const MAX_CRITERIA = 5;
export const MAX_CRITERION_LENGTH = 60;

// Kryteria po przecinku: bez pustych i bez powtórek (wielkość liter nie ma znaczenia).
export function splitCriteria(text: string): string[] {
  const unique = new Map<string, string>();
  for (const part of text.split(",").map((p) => p.trim()).filter(Boolean)) {
    if (!unique.has(part.toLocaleLowerCase("pl-PL"))) unique.set(part.toLocaleLowerCase("pl-PL"), part);
  }
  return [...unique.values()];
}

export const EMPTY_SECTION_TEXT = "brak danych";
export const REQUEST_TITLE = "Potrzebne uzupełnienie";

export const formatExecutedAt = (iso: string) =>
  new Date(iso).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "long", timeStyle: "short" });

// Zdanie z rekomendacją — to samo na stronie i w skopiowanym tekście.
export const recommendationTitle = (company: string, condition: string) =>
  `Rekomendacja: ${company} — najlepszy wybór, jeśli zależy Ci na ${condition}.`;

// Cały wynik misji jako zwykły tekst do schowka (tabela jako lista: kryterium, a pod nim firmy).
export function reportToText(title: string, report: MissionReport, executedAt: string): string {
  const blocks = [title];
  for (const section of report.sections) {
    blocks.push(`${section.title}\n${section.items ? section.items.map((item) => `- ${item}`).join("\n") : section.text}`);
  }
  if (report.request) return [title, `${REQUEST_TITLE}\n${report.request}`, `Misja wykonana: ${formatExecutedAt(executedAt)}`].join("\n\n");
  const table = report.table;
  if (table) {
    for (const row of table.rows) {
      blocks.push(`${row.criterion}\n${table.companies.map((company, i) => `- ${company}: ${row.cells[i] ?? "brak danych"}`).join("\n")}`);
    }
    if (table.audience) blocks.push(`Dla kogo wybieramy: ${table.audience}`);
    const pick = table.recommendation;
    if (pick) blocks.push(`${recommendationTitle(pick.company, pick.condition)} ${pick.reason}`);
    if (table.notes.length) blocks.push(table.notes.join("\n"));
  }
  const meeting = report.meeting;
  if (meeting) {
    const list = (items: string[]) => items.map((item) => `- ${item}`).join("\n") || EMPTY_SECTION_TEXT;
    blocks.push(`Ustalenia\n${list(meeting.decisions)}`);
    blocks.push(`Zadania\n${list(meeting.tasks.map((t) => `${t.who}: ${t.what} (${t.due})`))}`);
    blocks.push(`Pytania otwarte\n${list(meeting.questions)}`);
  } else {
    const empty = table ? NO_SOURCES_TABLE_TEXT : NO_SOURCES_TEXT;
    blocks.push(`Źródła\n${report.sources.map((s, i) => `[${i + 1}] ${s.title} — ${s.url}`).join("\n") || empty}`);
  }
  blocks.push(`Misja wykonana: ${formatExecutedAt(executedAt)}`);
  return blocks.join("\n\n");
}
