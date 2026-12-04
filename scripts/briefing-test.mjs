// Ręczne wywołanie porannego briefingu na lokalnym serwerze. Użycie: npm run briefing:test
// Sekret wczytuje wbudowany mechanizm Node; skrypt nigdy go nie wypisuje.
const ENDPOINT = "http://localhost:3000/api/cron/morning";

function stop(message) {
  console.error(message);
  process.exit(1);
}

try {
  process.loadEnvFile(".env.local");
} catch {
  stop("Nie udało się wczytać pliku .env.local (powinien leżeć w głównym folderze projektu).");
}
if (!process.env.CRON_SECRET) stop("W .env.local brakuje zmiennej CRON_SECRET.");

let response;
try {
  response = await fetch(ENDPOINT, {
    headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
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

console.log(`Status: ${response.status}`);
const body = await response.json().catch(() => null);
console.log(body?.briefing?.content ?? body?.message ?? "Odpowiedź nie zawiera briefingu ani komunikatu.");
if (!response.ok) process.exitCode = 1;
