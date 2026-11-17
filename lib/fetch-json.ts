// Wspólne pobieranie JSON-a dla narzędzi: limit czasu i brak wyjątków.
// status: null = serwis nie odpowiedział (brak sieci, timeout); w przeciwnym razie kod HTTP.
export type JsonResult = { ok: boolean; status: number | null; data: unknown };

const TIMEOUT_MS = 5000;

export async function fetchJson(
  url: string,
  fetchFn: typeof fetch = fetch,
  headers: Record<string, string> = {},
): Promise<JsonResult> {
  let response: Response;
  try {
    response = await fetchFn(url, {
      headers: { Accept: "application/json", ...headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { ok: false, status: null, data: undefined };
  }
  const data = await response.json().catch(() => undefined);
  return { ok: response.ok, status: response.status, data };
}
