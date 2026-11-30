import { requireSession } from "../../../lib/auth/user";
import { findPlace } from "../../../lib/weather";
import { placeSummary, travelCardTasks } from "../../../lib/travel";

// Dane do asystenta podróży: pięć kart z funkcji narzędzi agenta. Bez modelu — same API.
// Odpowiedź to strumień NDJSON (jeden JSON w linii): najpierw miejsce, potem każda karta, gdy tylko jest gotowa,
// na końcu „done”. Dzięki temu wolne źródło nie blokuje pozostałych kart w przeglądarce.
export async function POST(req: Request) {
  // Najpierw sesja — bez niej nie odpytujemy żadnego źródła.
  const denied = await requireSession();
  if (denied) return denied;

  const body = await req.json().catch(() => null);
  const city = typeof body?.city === "string" ? body.city.trim() : "";
  const date = typeof body?.date === "string" ? body.date : "";
  if (city.length < 2 || city.length > 80) {
    return Response.json({ ok: false, message: "Podaj nazwę miasta (od 2 do 80 znaków)." }, { status: 400 });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
    return Response.json({ ok: false, message: "Podaj datę wyjazdu w formacie RRRR-MM-DD." }, { status: 400 });
  }

  // Bez miasta nie ma kraju ani strefy czasowej — to jeden błąd dla całej strony, nie pięć.
  const place = await findPlace(city);
  if ("blad" in place) return Response.json({ ok: false, message: place.blad }, { status: 404 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (line: object) => controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      send({ type: "place", ...placeSummary(place, date) });
      // Każda karta ma w środku własny limit czasu i obsługę błędów, więc żadna obietnica tu nie odrzuca.
      await Promise.all(travelCardTasks(place, date).map((task) => task.then((card) => send({ type: "card", card }))));
      send({ type: "done" });
      controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
