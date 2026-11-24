import { createClient } from "./server";

export type AuthUser = { id: string; email: string | null };

// Jedyne miejsce, które ustala, kim jest użytkownik. Tożsamość pochodzi WYŁĄCZNIE ze zweryfikowanej sesji:
// getClaims() sprawdza podpis tokenu (a nie samo odczytuje ciasteczko, jak getSession()).
// Nigdy nie bierzemy identyfikatora z formularza, adresu strony ani z odpowiedzi modelu.
// Każdy błąd (brak zmiennych, brak sesji, zły podpis, awaria) = brak użytkownika.
export async function getUser(): Promise<AuthUser | null> {
  // createClient() poza try/catch: czytanie ciasteczek rzuca w Next specjalny sygnał „renderuj dynamicznie”,
  // którego nie wolno połknąć — inaczej strona zostałaby zbudowana jako statyczna.
  const supabase = await createClient();
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.auth.getClaims();
    if (error || !data?.claims?.sub) return null;
    const email = data.claims.email;
    return { id: data.claims.sub, email: typeof email === "string" ? email : null };
  } catch {
    return null;
  }
}

// Bramka dla endpointów API: odpowiedź 401, gdy brak zalogowanego użytkownika, albo null, gdy można działać dalej.
// Wywoływana jako pierwsza — przed bazą, modelem i zewnętrznymi API.
// Ciało ma oba pola (message i error), bo klienci czytają różne: endpointy tekstowe „message”, endpoint obrazu „error”.
export async function requireSession(): Promise<Response | null> {
  if (await getUser()) return null;
  const message = "Brak dostępu. Zaloguj się.";
  return Response.json({ ok: false, error: message, message }, { status: 401 });
}
