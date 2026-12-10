// Wysyła testowe zdarzenie na lokalny serwer.
//   npm run webhook:test            — poprawne zdarzenie (oczekiwane 200),
//   npm run webhook:test:bad-secret — zły sekret (oczekiwane 401),
//   npm run webhook:test:bad-data   — zdarzenie bez pola type (oczekiwane 400),
//   npm run webhook:test:repeat     — to samo nowe zdarzenie dwa razy naraz (jeden wpis i jedna „powtórka”),
//   npm run webhook:test:rezerwacja — nowa rezerwacja na sobotę (notatka z ostrzeżeniem o weekendzie).
// Sekret wczytuje wbudowany mechanizm Node; skrypt nigdy go nie wypisuje.
const ENDPOINT = "http://localhost:3000/api/webhook";
const EVENT = {
  event_id: "evt-101",
  type: "nowa_opinia",
  data: {
    klient: "Irena Sowa",
    ocena: 2,
    tresc: "Kurs był ciekawy, ale kubek pękł po tygodniu i nikt nie odpisał na moją reklamację.",
  },
};

const RESERVATION = {
  event_id: `rez-${Date.now()}`,
  type: "nowa_rezerwacja",
  data: { klient: "Jan Kowalski", kurs: "Ceramika dla początkujących", termin: "2026-12-19", liczba_osob: 2 },
};

const MODE = process.argv[2];
const EXPECTED = { "bad-secret": 401, "bad-data": 400 }[MODE] ?? 200;
// JSON.stringify pomija pola z wartością undefined, więc w bad-data „type” w ogóle nie zostaje wysłane.
const event =
  MODE === "rezerwacja"
    ? RESERVATION
    : MODE === "bad-data"
      ? { ...EVENT, type: undefined }
      : MODE === "repeat"
        ? { ...EVENT, event_id: `evt-${Date.now()}` }
        : EVENT;
const body = JSON.stringify(event);

function stop(message) {
  console.error(message);
  process.exit(1);
}

try {
  process.loadEnvFile(".env.local");
} catch {
  stop("Nie udało się wczytać pliku .env.local (powinien leżeć w głównym folderze projektu).");
}
if (!process.env.WEBHOOK_SECRET) stop("W .env.local brakuje zmiennej WEBHOOK_SECRET.");
const secret = MODE === "bad-secret" ? "to-jest-zly-sekret" : process.env.WEBHOOK_SECRET;

async function send() {
  try {
    return await fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(70_000),
    });
  } catch (error) {
    stop(
      error.name === "TimeoutError"
        ? "Serwer nie odpowiedział w ciągu 70 sekund."
        : "Serwer nie odpowiada na http://localhost:3000. Uruchom w drugim oknie: npm run dev",
    );
  }
}

async function show(response) {
  console.log(`Status: ${response.status}`);
  const answer = await response.json().catch(() => null);
  const report = answer?.podsumowanie;
  if (report) console.log(`Wyzwalacz: ${report.wyzwalacz} | status: ${report.status} | godzina: ${report.godzina}`);
  console.log(answer?.briefing?.content ?? answer?.message ?? "Odpowiedź nie zawiera notatki ani komunikatu.");
  if (response.status !== EXPECTED) {
    console.log(`Oczekiwany status: ${EXPECTED}.`);
    process.exitCode = 1;
  } else if (EXPECTED !== 200) {
    console.log("Dobrze: wywołanie odrzucone.");
  }
}

if (MODE === "repeat") {
  console.log(`Wysyłam dwa razy naraz zdarzenie ${event.event_id}…`);
  for (const [i, response] of (await Promise.all([send(), send()])).entries()) {
    console.log(`\n--- Wywołanie ${i + 1}`);
    await show(response);
  }
} else {
  await show(await send());
}
