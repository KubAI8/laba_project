import { recordEvent } from "../../../../lib/auth/security-log";
import { usageTracker } from "../../../../lib/usage";
import { embedMany } from "ai";
import { requireSession } from "../../../../lib/auth/user";
import { checkRateLimit } from "../../../../lib/auth/rate-limit";
import { requireAdmin } from "../../../../lib/auth/admin";
import { documentProblem } from "../../../../lib/input-guard";
import { getSupabase } from "../../../../lib/supabase";
import { getEmbeddingModel } from "../../../../lib/model";
import { createCostMeter } from "../../../../lib/cost";
import { findDocumentsByTitle, saveDocumentText, validateUpload } from "../../../../lib/knowledge";

// Zapis wklejonego dokumentu (tytuł + treść) do bazy wiedzy, razem z embeddingami.
// Odpowiedź to strumień linii JSON (po jednej na zdarzenie): kolejne etapy importu, a na końcu wynik — formularz pokazuje je na żywo.
// Błędy przed startem (sesja, walidacja, konfiguracja, „dokument już istnieje”) wracają zwykłym JSON-em z kodem HTTP.
export async function POST(req: Request) {
  // Najpierw sesja — bez niej nie dotykamy bazy ani modelu.
  const denied = await requireSession();
  if (denied) return denied;
  const usage = usageTracker();
  const limited = await checkRateLimit("/api/knowledge/upload", process.env.OPENROUTER_EMBEDDING_MODEL, usage);
  if (limited) return limited;
  const forbidden = await requireAdmin();
  if (forbidden) return forbidden;

  const body = await req.json().catch(() => null);
  const input = validateUpload(body);
  if (input.ok === false) return Response.json({ ok: false, message: input.message }, { status: 400 });
  const rejected = documentProblem(input.title, input.content);
  if (rejected) {
    await recordEvent("odrzucony dokument", "polecenie dla asystenta w dokumencie");
    return Response.json({ ok: false, message: rejected }, { status: 400 });
  }

  const db = getSupabase();
  if (!db) {
    return Response.json({ ok: false, message: "Brak połączenia z bazą. Sprawdź konfigurację Supabase i spróbuj ponownie." }, { status: 503 });
  }
  const meter = createCostMeter();
  const embedding = getEmbeddingModel(meter.fetch, usage);
  if (!embedding) {
    return Response.json(
      { ok: false, message: "Brak konfiguracji modelu embeddingów (OPENROUTER_API_KEY, OPENROUTER_EMBEDDING_MODEL). Dokument nie został zapisany." },
      { status: 503 },
    );
  }

  // Ten sam tytuł = nowa wersja zastępuje starą, ale tylko za wyraźną zgodą (replace: true) — przeglądarka pyta o potwierdzenie.
  const existing = await findDocumentsByTitle(db, input.title);
  if (existing.ok === false) {
    console.warn("Sprawdzenie tytułów nie powiodło się:", existing.message);
    return Response.json({ ok: false, message: "Nie udało się sprawdzić, czy dokument o tym tytule już istnieje. Spróbuj ponownie." }, { status: 502 });
  }
  const replace = (body as { replace?: unknown }).replace === true;
  if (existing.ids.length && !replace) {
    return Response.json(
      { ok: false, code: "exists", message: `Dokument „${input.title}” już jest w bazie. Potwierdź zastąpienie, żeby podmienić go na nową wersję.` },
      { status: 409 },
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      try {
        const saved = await saveDocumentText(
          db,
          input.title,
          input.content,
          async (values) => (await embedMany({ model: embedding.model, values })).embeddings,
          { replaceIds: existing.ids, chunking: input.chunking, onStage: (stage) => send({ type: "stage", stage }) },
        );
        const cost = await meter.cost();
        send(saved.ok === true ? { type: "done", ok: true, title: input.title, ...saved, cost } : { type: "done", ok: false, ...saved, cost });
      } catch (error) {
        console.warn("Import dokumentu przerwany niespodziewanym błędem:", error instanceof Error ? error.message : error);
        send({ type: "done", ok: false, stage: "save", message: "Import przerwał niespodziewany błąd. Dokument mógł się nie zapisać." });
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
