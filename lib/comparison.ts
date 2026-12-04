import { generateText, NoObjectGeneratedError, Output, type LanguageModel, type ToolSet } from "ai";
import { z } from "zod";
import { splitCriteria } from "./mission-texts.ts";
import { DATA_GUARD, cleanBlock, numberedSources, research, stripLinks, type MissionSource } from "./mission-research.ts";
import type { TableMission } from "./missions.ts";

// Misja z tabelą: osobne wyszukiwanie dla każdej firmy, potem model wypełnia tylko komórki. Nazwy kolumn i wierszy pochodzą
// z formularza, a komórka bez wskazanego źródła tej firmy to zawsze „brak danych” — decyduje o tym serwer, nie model.

export type ComparisonTable = {
  companies: string[];
  audience: string; // „Dla kogo wybieramy” z formularza
  rows: { criterion: string; cells: (string | null)[] }[]; // null = brak danych
  recommendation: { company: string; condition: string; reason: string } | null;
  notes: string[];
};

const LETTERS = ["A", "B", "C", "D", "E"] as const;
// Gdy „brak danych” to więcej niż ta część tabeli, nie ma z czego polecać.
export const MAX_MISSING_SHARE = 1 / 3;

export function comparisonSchema(criteriaCount: number, companyCount: number) {
  const letters = LETTERS.slice(0, companyCount);
  const cell = z.strictObject({
    wartosc: z.string().describe("Krótka informacja po polsku albo „brak danych”"),
    zrodlo: z.number().int().nullable().describe("Numer źródła TEJ firmy, z którego pochodzi informacja; null, gdy brak danych"),
  });
  const row = z.strictObject(Object.fromEntries(letters.map((letter) => [letter, cell])));
  return z.strictObject({
    ...Object.fromEntries(Array.from({ length: criteriaCount }, (_, i) => [`k${i + 1}`, row])),
    rekomendacja: z.enum(letters as [string, ...string[]]),
    podstawy: z
      .array(z.enum(Array.from({ length: criteriaCount }, (_, i) => `k${i + 1}`) as [string, ...string[]]))
      .min(1)
      .describe("Kryteria z tabeli, z których wynika rekomendacja"),
    warunek: z.string().describe("Dokończenie zdania „najlepszy wybór, jeśli zależy Ci na…”, np. „niskiej cenie”"),
    uzasadnienie: z.string().describe("Dokładnie jedno zdanie po polsku"),
  });
}

type Cell = { wartosc: string; zrodlo: number | null };

export function buildTable(
  companies: string[],
  criteria: string[],
  sources: MissionSource[][],
  raw: unknown,
  notes: string[] = [],
  audience = "",
) {
  const parsed = comparisonSchema(criteria.length, companies.length).safeParse(raw);
  if (!parsed.success) return null;
  const data = parsed.data as Record<string, unknown> & { rekomendacja: (typeof LETTERS)[number]; uzasadnienie: string; warunek: string; podstawy: string[] };
  const rows = criteria.map((criterion, k) => ({
    criterion,
    cells: LETTERS.slice(0, companies.length).map((letter, i) => {
      const { wartosc, zrodlo } = (data[`k${k + 1}`] as Record<string, Cell>)[letter];
      const text = stripLinks(wartosc);
      const sourced = zrodlo !== null && zrodlo >= 1 && zrodlo <= sources[i].length;
      return sourced && text && !/^brak danych\.?$/i.test(text) ? text : null;
    }),
  }));
  const chosen = LETTERS.indexOf(data.rekomendacja);
  const reason = stripLinks(data.uzasadnienie);
  const condition = stripLinks(data.warunek).replace(/^(jeśli zależy ci )?na\s+/i, "").replace(/[.…]+$/, "").trim();
  const table: ComparisonTable = { companies, audience, rows, recommendation: null, notes: [...notes] };
  // Czy są podstawy do rekomendacji, rozstrzyga serwer na podstawie tabeli.
  const cells = rows.flatMap((row) => row.cells);
  const missing = cells.filter((cell) => cell === null).length;
  const grounded = data.podstawy.every((key) => rows[Number(key.slice(1)) - 1].cells[chosen] !== null);
  if (missing > cells.length * MAX_MISSING_SHARE) {
    table.notes.push(`Nie mam podstaw do rekomendacji: w tabeli brakuje ${missing} z ${cells.length} informacji.`);
  } else if (!grounded || !reason || !condition) {
    table.notes.push("Nie mam podstaw do rekomendacji: tabela nie potwierdza warunku, na którym miałaby się opierać.");
  } else {
    table.recommendation = { company: companies[chosen], condition, reason };
  }
  return table;
}

const emptyTable = (companies: string[], criteria: string[], audience: string, notes: string[]): ComparisonTable => ({
  companies,
  audience,
  rows: criteria.map((criterion) => ({ criterion, cells: companies.map(() => null) })),
  recommendation: null,
  notes: [...notes, "Nie mam podstaw do rekomendacji: w tabeli nie ma żadnych danych."],
});

export async function runComparison({
  mission,
  values,
  researchModel,
  writeModel,
  tools,
  abortSignal,
}: {
  mission: TableMission;
  values: Record<string, string>;
  researchModel: LanguageModel;
  writeModel: LanguageModel;
  tools: ToolSet;
  abortSignal: AbortSignal;
}) {
  // Puste (opcjonalne) pola firm pomijamy — porównujemy tyle, ile podano.
  const companies = mission.companyFields.map((name) => cleanBlock(values[name] ?? "")).filter(Boolean);
  const criteria = splitCriteria(cleanBlock(values[mission.criteriaField]));
  const audience = cleanBlock(values[mission.audienceField] ?? "");
  const audienceLine = audience ? `Dla kogo wybieramy: ${audience}\n` : "";
  const criteriaList = criteria.map((c, i) => `k${i + 1}: ${c}`).join("\n");

  const settled = await Promise.allSettled(
    companies.map((company) =>
      research({
        model: researchModel,
        instructions: mission.researchInstructions,
        prompt: `<dane>\nFirma lub produkt: ${company}\n${audienceLine}Kryteria:\n${criteriaList}\n</dane>`,
        tools,
        abortSignal,
      }),
    ),
  );
  const failures = settled.flatMap((result) => (result.status === "rejected" ? [result.reason] : []));
  if (failures.length === companies.length) throw failures[0];
  const found = settled.map((result) => (result.status === "fulfilled" ? result.value : { text: "", sources: [] }));
  const notes = settled.flatMap((result, i) => (result.status === "rejected" ? [`Nie udało się wyszukać informacji o: ${companies[i]}.`] : []));

  const sources = found.map((item) => item.sources);
  const allSources = [...new Map(sources.flat().map((source) => [source.url, source])).values()];
  if (allSources.length === 0) return { table: emptyTable(companies, criteria, audience, notes), sources: allSources };

  const blocks = found.map((item, i) => {
    const list = numberedSources(item.sources) || "brak źródeł";
    return `Firma ${LETTERS[i]}: ${companies[i]}\nŹródła firmy ${LETTERS[i]}:\n${list}\nNotatki:\n${item.sources.length ? cleanBlock(item.text) : "brak"}`;
  });
  try {
    const written = await generateText({
      model: writeModel,
      instructions: mission.writeInstructions + DATA_GUARD,
      prompt: `<dane>\n${audienceLine}Kryteria:\n${criteriaList}\n</dane>\n<notatki>\n${blocks.join("\n\n")}\n</notatki>`,
      output: Output.object({ name: "mission_comparison", schema: comparisonSchema(criteria.length, companies.length) }),
      abortSignal,
    });
    const table = written.finishReason === "stop" ? buildTable(companies, criteria, sources, written.output, notes, audience) : null;
    return table ? { table, sources: allSources } : null;
  } catch (error) {
    if (NoObjectGeneratedError.isInstance(error)) return null;
    throw error;
  }
}
