// Komunikat błędu w oknie rozmowy. useChat wkłada do error.message całą treść odpowiedzi serwera: zwykły tekst
// albo JSON z polem „message” (brak sesji, limit, konfiguracja). Pokazujemy to, co napisał serwer.
export function chatErrorText(error: Error): string {
  if (error.name === "TypeError") return "Brak połączenia z serwerem. Spróbuj ponownie.";
  try {
    const data = JSON.parse(error.message);
    if (typeof data?.message === "string") return data.message;
  } catch {
    // zwykły tekst
  }
  return error.message || "Nie udało się przygotować odpowiedzi. Spróbuj ponownie.";
}
