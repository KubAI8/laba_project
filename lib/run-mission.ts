import { generateText, NoObjectGeneratedError, Output, type LanguageModel, type ToolSet } from "ai";
import { z } from "zod";
import { MAX_TASK_MS } from "./agent-limits.ts";
import { runComparison, type ComparisonTable } from "./comparison.ts";
import { runMeeting, type Meeting } from "./meeting.ts";
import { DATA_GUARD, cleanBlock, numberedSources, research, stripLinks, stripMarkers, type MissionSource } from "./mission-research.ts";
import { missingData, type Mission, type ReportMission } from "./missions.ts";

// Misja od danych wejściowych do wyniku: (1) agent szuka w internecie, (2) układa wynik w ustalonych polach sprawdzanych na serwerze.
// Nic nie jest zapisywane ani wysyłane.

export { collectSources, stripLinks } from "./mission-research.ts";
export type { MissionSource };
export type ReportSection = { title: string; text?: string; items?: string[] };
export type MissionReport = { sections: ReportSection[]; sources: MissionSource[]; table?: ComparisonTable; meeting?: Meeting; request?: string }; // request = prośba o uzupełnienie danych zamiast wyniku
export type MissionResult = { ok: true; report: MissionReport } | { ok: false; message: string; status: number };

export function sectionsSchema(mission: ReportMission) {
  const fact = z.strictObject({ tekst: z.string(), zrodlo: z.number().int().describe("Numer źródła z listy") });
  return z.strictObject(
    Object.fromEntries(
      mission.sections.map((section) => {
        const about = `${section.title}: ${section.hint}`;
        if (section.kind === "text") return [section.key, z.string().describe(about)];
        const item = section.kind === "facts" ? fact : z.string();
        return [section.key, z.array(item).min(section.min).max(section.max).describe(about)];
      }),
    ),
  );
}

type Fact = { tekst: string; zrodlo: number };
const clean = (text: string) => stripMarkers(stripLinks(text));

export function buildSections(mission: ReportMission, raw: unknown, sourceCount: number): ReportSection[] | null {
  const parsed = sectionsSchema(mission).safeParse(raw);
  if (!parsed.success) return null;
  const sections: ReportSection[] = [];
  for (const section of mission.sections) {
    const value = (parsed.data as Record<string, unknown>)[section.key];
    const title = section.title;
    if (section.kind === "text") {
      const text = clean(value as string);
      if (!text) return null;
      sections.push({ title, text });
    } else if (section.kind === "facts") {
      // Fakt bez prawdziwego numeru źródła nie jest pokazywany; gdy nie zostaje żaden, wynik jest odrzucony.
      const items = (value as Fact[]).flatMap(({ tekst, zrodlo }) => {
        const text = clean(tekst).replace(/[.;]+$/, "");
        return text && zrodlo >= 1 && zrodlo <= sourceCount ? [`${text} [${zrodlo}]`] : [];
      });
      if (items.length === 0) return null;
      sections.push({ title, items });
    } else {
      const items = (value as string[]).map(clean).filter(Boolean);
      if (items.length >= section.min && items.length > 0) sections.push({ title, items });
      else if (section.min === 0 && section.emptyText) sections.push({ title, text: section.emptyText });
      else return null;
    }
  }
  return sections;
}

const BAD_LAYOUT: MissionResult = { ok: false, status: 502, message: "Agent nie ułożył wyniku w wymaganym układzie. Spróbuj ponownie." };

export async function runMission({
  mission,
  values,
  researchModel,
  writeModel,
  tools,
  timeoutMs = MAX_TASK_MS,
}: {
  mission: Mission;
  values: Record<string, string>;
  researchModel: LanguageModel;
  writeModel: LanguageModel;
  tools: ToolSet;
  timeoutMs?: number;
}): Promise<MissionResult> {
  const request = missingData(mission, values);
  if (request) return { ok: true, report: { sections: [], sources: [], request } };
  // Jeden limit czasu na całą misję (wszystkie kroki razem).
  const abortSignal = AbortSignal.timeout(timeoutMs);
  if (mission.kind === "notes") {
    const outcome = await runMeeting(mission, values, writeModel, abortSignal);
    return outcome ? { ok: true, report: { sections: [], sources: [], ...outcome } } : BAD_LAYOUT;
  }
  if (mission.kind === "table") {
    const compared = await runComparison({ mission, values, researchModel, writeModel, tools, abortSignal });
    return compared ? { ok: true, report: { sections: [], ...compared } } : BAD_LAYOUT;
  }
  const data = `<dane>\n${mission.fields.map((f) => `${f.label}: ${cleanBlock(values[f.name])}`).join("\n")}\n</dane>`;
  const notes = await research({ model: researchModel, instructions: mission.researchInstructions, prompt: data, tools, abortSignal });
  const sources = notes.sources;
  if (sources.length === 0) return { ok: true, report: { sections: [], sources } };

  try {
    const written = await generateText({
      model: writeModel,
      instructions: mission.writeInstructions + DATA_GUARD,
      prompt: `${data}\n<notatki>\nLista źródeł:\n${numberedSources(sources)}\n\nNotatki:\n${cleanBlock(notes.text)}\n</notatki>`,
      output: Output.object({ name: "mission_report", schema: sectionsSchema(mission) }),
      abortSignal,
    });
    const sections = written.finishReason === "stop" ? buildSections(mission, written.output, sources.length) : null;
    return sections ? { ok: true, report: { sections, sources } } : BAD_LAYOUT;
  } catch (error) {
    if (NoObjectGeneratedError.isInstance(error)) return BAD_LAYOUT;
    throw error;
  }
}
