import type { SupabaseClient } from "@supabase/supabase-js";

// Praca agenta w tle. Odpowiedź kończy się na serwerze niezależnie od przeglądarki (zmiana rozmowy, F5, zamknięta karta),
// a stan „agent pracuje” leży w wierszu rozmowy (conversations.running_since, stop_requested, pending_text).
// Tylko serwer — klient bazy przychodzi z lib/supabase.ts.

// Praca starsza niż to jest uznawana za martwą (np. serwer padł w trakcie), żeby rozmowa nie została „w toku” na zawsze.
export const RUN_STALE_MS = 5 * 60_000;
// Jak często trwająca odpowiedź zagląda do bazy, czy ktoś kliknął Stop.
export const STOP_POLL_MS = 1500;
const PENDING_TEXT_MAX = 2000;

export function isFreshRun(runningSince: unknown, now: number = Date.now()): boolean {
  if (typeof runningSince !== "string") return false;
  const started = Date.parse(runningSince);
  return Number.isFinite(started) && now - started < RUN_STALE_MS;
}

// Oznacza początek pracy nad pytaniem. „busy” = w tej rozmowie agent jeszcze odpowiada na poprzednie pytanie —
// dwie odpowiedzi naraz pomieszałyby kolejność wiadomości. (Odczyt i zapis to dwa zapytania; przy jednym użytkowniku wystarcza.)
// „foreign” = rozmowa o tym id należy do kogoś innego (id wymyśla przeglądarka): baza pokazuje nam tylko własne wiersze, więc jej
// nie widać, a upsert z ignoreDuplicates niczego nie zgłasza. Wtedy nic nie zaczynamy.
export async function startRun(
  supabase: SupabaseClient,
  { conversationId, title, pendingText }: { conversationId: string; title: string; pendingText: string },
): Promise<"started" | "busy" | "foreign"> {
  const created = await supabase
    .from("conversations")
    .upsert({ id: conversationId, title }, { onConflict: "id", ignoreDuplicates: true });
  if (created.error) throw created.error;

  const state = await supabase.from("conversations").select("running_since").eq("id", conversationId).maybeSingle();
  if (state.error) throw state.error;
  if (!state.data) return "foreign";
  if (isFreshRun(state.data.running_since)) return "busy";

  const marked = await supabase
    .from("conversations")
    .update({ running_since: new Date().toISOString(), stop_requested: false, pending_text: pendingText.slice(0, PENDING_TEXT_MAX) })
    .eq("id", conversationId);
  if (marked.error) throw marked.error;
  return "started";
}

export async function finishRun(supabase: SupabaseClient, conversationId: string): Promise<void> {
  const cleared = await supabase
    .from("conversations")
    .update({ running_since: null, stop_requested: false, pending_text: null })
    .eq("id", conversationId);
  if (cleared.error) throw cleared.error;
}

export async function getRunState(
  supabase: SupabaseClient,
  conversationId: string,
): Promise<{ running: boolean; pendingText: string | null }> {
  const state = await supabase
    .from("conversations")
    .select("running_since, pending_text")
    .eq("id", conversationId)
    .maybeSingle();
  if (state.error) throw state.error;
  const running = isFreshRun(state.data?.running_since);
  return { running, pendingText: running ? (state.data?.pending_text ?? null) : null };
}

// Stop działa przez bazę, bo zerwanie połączenia nie znaczy już „przerwij” — przeglądarka mogła po prostu zmienić rozmowę.
export async function requestStop(supabase: SupabaseClient, conversationId: string): Promise<boolean> {
  const { running } = await getRunState(supabase, conversationId);
  if (!running) return false;
  const marked = await supabase.from("conversations").update({ stop_requested: true }).eq("id", conversationId);
  if (marked.error) throw marked.error;
  return true;
}

async function isStopRequested(supabase: SupabaseClient, conversationId: string): Promise<boolean> {
  const state = await supabase.from("conversations").select("stop_requested").eq("id", conversationId).maybeSingle();
  if (state.error) throw state.error;
  return state.data?.stop_requested === true;
}

// Pilnuje trwającej odpowiedzi: signal przerywa model po kliknięciu Stop, end() zamyka pracę (raz),
// a done jest obietnicą dla after() — dzięki niej serwer nie usypia funkcji, zanim odpowiedź zostanie zapisana.
// track() dokłada zadania, które mają dokończyć się po odpowiedzi (np. nadanie tytułu): nie opóźniają end(),
// ale done czeka na nie. Zegar maxMs zamyka pracę sam, gdyby strumień nigdy nie dotarł do końca.
export function watchRun(
  supabase: SupabaseClient,
  conversationId: string,
  maxMs: number,
  pollMs: number = STOP_POLL_MS,
): { signal: AbortSignal; done: Promise<void>; end: () => Promise<void>; track: (task: Promise<unknown>) => void } {
  const controller = new AbortController();
  let finished = false;
  let polling = false;
  const tracked: Promise<unknown>[] = [];
  let resolveDone: () => void = () => {};
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });

  const poll = setInterval(async () => {
    if (polling) return; // poprzednie sprawdzenie jeszcze trwa
    polling = true;
    try {
      if (await isStopRequested(supabase, conversationId)) controller.abort();
    } catch (error) {
      console.warn("Nie udało się sprawdzić, czy kliknięto Stop:", error);
    } finally {
      polling = false;
    }
  }, pollMs);

  const end = async () => {
    if (finished) return;
    finished = true;
    clearInterval(poll);
    clearTimeout(guard);
    try {
      await finishRun(supabase, conversationId);
    } catch (error) {
      console.warn("Nie udało się zakończyć pracy w tle:", error);
    }
    void Promise.allSettled(tracked).then(resolveDone);
  };
  const guard = setTimeout(end, maxMs);

  const track = (task: Promise<unknown>) => {
    tracked.push(task.catch((error) => console.warn("Zadanie po odpowiedzi nie powiodło się:", error)));
  };

  return { signal: controller.signal, done, end, track };
}
