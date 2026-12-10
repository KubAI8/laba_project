import { recordEvent } from "../../../../lib/auth/security-log";
import { usageTracker } from "../../../../lib/usage";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { embedMany } from "ai";
import { requireSession } from "../../../../lib/auth/user";
import { checkRateLimit } from "../../../../lib/auth/rate-limit";
import { requireAdmin } from "../../../../lib/auth/admin";
import { documentProblem } from "../../../../lib/input-guard";
import { getSupabase } from "../../../../lib/supabase";
import { getEmbeddingModel } from "../../../../lib/model";
import { createCostMeter } from "../../../../lib/cost";
import { KNOWLEDGE_DIR, parseDocument, replaceDocument } from "../../../../lib/knowledge";

// Wczytuje dokumenty z docs/baza-wiedzy do bazy (fragmenty + embeddingi). Można wołać ponownie — stara wersja jest zastępowana.
export async function POST() {
  // Najpierw sesja — bez niej nie dotykamy bazy ani modelu.
  const denied = await requireSession();
  if (denied) return denied;
  const usage = usageTracker();
  const limited = await checkRateLimit("/api/knowledge/ingest", process.env.OPENROUTER_EMBEDDING_MODEL, usage);
  if (limited) return limited;
  const forbidden = await requireAdmin();
  if (forbidden) return forbidden;

  const db = getSupabase();
  const meter = createCostMeter();
  const embedding = getEmbeddingModel(meter.fetch, usage);
  if (!db || !embedding) {
    return Response.json(
      { ok: false, message: "Brak konfiguracji: uzupełnij SUPABASE_URL, SUPABASE_SECRET_KEY, OPENROUTER_API_KEY i OPENROUTER_EMBEDDING_MODEL." },
      { status: 500 },
    );
  }

  const dir = path.join(process.cwd(), KNOWLEDGE_DIR);
  let files: string[];
  try {
    files = (await readdir(dir)).filter((name) => name.endsWith(".md")).sort();
  } catch {
    return Response.json({ ok: false, message: `Nie znaleziono katalogu ${KNOWLEDGE_DIR}.` }, { status: 404 });
  }

  const report: { file: string; title?: string; chunks?: number; error?: string }[] = [];
  for (const file of files) {
    const text = await readFile(path.join(dir, file), "utf8");
    const rejected = documentProblem(file, text);
    if (rejected) {
      await recordEvent("odrzucony dokument", "polecenie dla asystenta w dokumencie");
      report.push({ file, error: rejected });
      continue;
    }
    const doc = parseDocument(text);
    if (!doc) {
      report.push({ file, error: "Brak tytułu („# ”) albo sekcji z treścią." });
      continue;
    }
    try {
      const { embeddings } = await embedMany({ model: embedding.model, values: doc.chunks.map((chunk) => chunk.content) });
      const saved = await replaceDocument(db, doc, embeddings);
      report.push(saved.ok === true ? { file, title: doc.title, chunks: saved.chunks } : { file, title: doc.title, error: saved.message });
    } catch (error) {
      report.push({ file, title: doc.title, error: error instanceof Error ? error.message : "Błąd embeddingu." });
    }
  }
  const ok = report.length > 0 && report.every((item) => !item.error);
  return Response.json({ ok, model: embedding.modelId, documents: report, cost: await meter.cost() }, { status: ok ? 200 : 502 });
}
