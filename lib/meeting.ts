import { generateText, NoObjectGeneratedError, Output, type LanguageModel } from "ai";
import { z } from "zod";
import { DATA_GUARD, cleanBlock } from "./mission-research.ts";
import type { NotesMission } from "./missions.ts";

// Misja bez narzędzi: notatki → ustalenia, zadania i pytania otwarte. Każde zadanie ma osobę i termin albo wyraźny dopisek,
// a osoby i terminu, których nie ma w notatkach, serwer nie przepuszcza.
export const NO_PERSON = "brak danych";
export const NO_DEADLINE = "brak terminu (brak danych)";
export const MIN_NOTES_CHARS = 40;
export const MIN_NOTES_WORDS = 6;

export type MeetingTask = { who: string; what: string; due: string };
export type Meeting = { decisions: string[]; tasks: MeetingTask[]; questions: string[] };

export const meetingSchema = z.strictObject({
  sa_notatki: z.boolean().describe("false, gdy tekst nie jest notatkami ze spotkania albo nie da się z niego nic wyciągnąć"),
  czego_brakuje: z.string().nullable().describe("Gdy sa_notatki = false: czego brakuje i co uzupełnić; inaczej null"),
  ustalenia: z.array(z.string()),
  zadania: z.array(
    z.strictObject({
      co: z.string().describe("Co trzeba zrobić"),
      kto: z.string().nullable().describe("Osoba z notatek; null, gdy nie wskazano"),
      termin: z.string().nullable().describe("Termin przepisany dosłownie z notatek; null, gdy go nie ma"),
    }),
  ),
  pytania: z.array(z.string()),
});

const normalize = (text: string) => text.toLocaleLowerCase("pl-PL").replace(/\s+/g, " ").trim();

// Osoba: każde słowo musi mieć w notatkach słowo o tym samym początku (polska odmiana: „Ola” / „Oli”, „Marek” / „Marka”).
function knownPerson(who: string, notes: string) {
  const words = normalize(notes).match(/\p{L}+/gu) ?? [];
  const names = normalize(who).match(/\p{L}+/gu) ?? [];
  return names.length > 0 && names.every((name) => ["i", "oraz"].includes(name) || words.some((w) => w.startsWith(name.slice(0, Math.max(2, Math.min(3, name.length - 1))))));
}

// Mgliste określenia to nie termin.
const VAGUE_DEADLINE = /^(kiedyś|kiedys|później|pozniej|wkrótce|wkrotce|niedługo|niedlugo|w przyszłości|w wolnej chwili)$/;

// Termin: musi stać w notatkach tak, jak go podał model (bez początkowego „do”).
function knownDeadline(due: string, notes: string) {
  const core = normalize(due).replace(/^do /, "").replace(/[.,;]+$/, "");
  return core !== "" && !VAGUE_DEADLINE.test(core) && normalize(notes).includes(core);
}

const ASK = "Uzupełnij notatki i uruchom misję ponownie.";
export type MeetingOutcome = { meeting: Meeting } | { request: string };

// Pustych i zbyt krótkich notatek model w ogóle nie dostaje — odpowiedź jest od razu i nic nie kosztuje.
export function missingInput(notes: string): string | null {
  const text = notes.trim();
  if (!text) return `Brakuje notatek ze spotkania — pole jest puste. ${ASK}`;
  if (text.length < MIN_NOTES_CHARS || text.split(/\s+/).length < MIN_NOTES_WORDS) {
    return `Notatki są za krótkie, żeby coś z nich ustalić. Brakuje opisu: co postanowiono, kto ma co zrobić i do kiedy. ${ASK}`;
  }
  return null;
}

export function buildMeeting(notes: string, raw: unknown): MeetingOutcome | null {
  const parsed = meetingSchema.safeParse(raw);
  if (!parsed.success) return null;
  if (!parsed.data.sa_notatki) {
    const missing = parsed.data.czego_brakuje?.trim() || "To nie wygląda na notatki ze spotkania.";
    return { request: `${missing.replace(/[.\s]+$/, "")}. ${ASK}` };
  }
  const clean = (list: string[]) => list.map((item) => item.trim()).filter(Boolean);
  const tasks = parsed.data.zadania
    .filter((task) => task.co.trim())
    .map((task) => ({
      what: task.co.trim(),
      who: task.kto && knownPerson(task.kto, notes) ? task.kto.trim() : NO_PERSON,
      due: task.termin && knownDeadline(task.termin, notes) ? task.termin.trim() : NO_DEADLINE,
    }));
  const meeting = { decisions: clean(parsed.data.ustalenia), tasks, questions: clean(parsed.data.pytania) };
  if (!meeting.decisions.length && !tasks.length && !meeting.questions.length) {
    return { request: `W tekście nie ma ustaleń, zadań ani pytań. ${ASK}` };
  }
  return { meeting };
}

export async function runMeeting(
  mission: NotesMission,
  values: Record<string, string>,
  model: LanguageModel,
  abortSignal: AbortSignal,
): Promise<MeetingOutcome | null> {
  const notes = cleanBlock(values[mission.notesField]);
  const missing = missingInput(notes);
  if (missing) return { request: missing };
  try {
    const written = await generateText({
      model,
      instructions: mission.writeInstructions + DATA_GUARD,
      prompt: `<notatki>\n${notes}\n</notatki>`,
      output: Output.object({ name: "meeting_notes", schema: meetingSchema }),
      abortSignal,
    });
    return written.finishReason === "stop" ? buildMeeting(notes, written.output) : null;
  } catch (error) {
    if (NoObjectGeneratedError.isInstance(error)) return null;
    throw error;
  }
}
