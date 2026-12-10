// Ręczne wywołanie porannego briefingu.
//   npm run briefing:test — na lokalnym serwerze,
//   npm run briefing:prod — na Vercel, pod adresem ze zmiennej APP_URL.
// Sekret wczytuje wbudowany mechanizm Node; skrypt nigdy go nie wypisuje.
const PROD = process.argv[2] === "prod";
const PATH = "/api/cron/morning";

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

const base = PROD ? process.env.APP_URL : "http://localhost:3000";
if (!base) stop("W .env.local brakuje zmiennej APP_URL (adres aplikacji na Vercel, np. https://twoja-aplikacja.vercel.app).");
// Sekret idzie w nagłówku, więc poza własnym komputerem tylko szyfrowanym połączeniem.
if (PROD && !(URL.canParse(base) && new URL(base).protocol === "https:")) stop("APP_URL musi być pełnym adresem zaczynającym się od https://");
const endpoint = new URL(PATH, base);

let response;
try {
  response = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
    redirect: "manual",
    signal: AbortSignal.timeout(70_000),
  });
} catch (error) {
  stop(
    error.name === "TimeoutError"
      ? "Serwer nie odpowiedział w ciągu 70 sekund."
      : PROD
        ? `Serwer nie odpowiada na ${endpoint.origin}. Sprawdź APP_URL w .env.local.`
        : "Serwer nie odpowiada na http://localhost:3000. Uruchom w drugim oknie: npm run dev",
  );
}

console.log(`Status: ${response.status}`);
const body = await response.json().catch(() => null);
const report = body?.podsumowanie;
if (report) console.log(`Wyzwalacz: ${report.wyzwalacz} | status: ${report.status} | godzina: ${report.godzina}`);
console.log(body?.briefing?.content ?? body?.message ?? "Odpowiedź nie zawiera briefingu ani komunikatu.");
if (PROD && response.status === 401) console.log("Sprawdź, czy CRON_SECRET na Vercel jest taki sam jak w .env.local.");
if (!response.ok) process.exitCode = 1;
