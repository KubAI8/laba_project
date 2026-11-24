// Tłumaczy błędy Supabase Auth na komunikaty po polsku. Czysta funkcja — bez przeglądarki i sieci, więc łatwa do testu.
// Supabase zwraca stabilny kod (error.code); komunikat po angielsku (error.message) bywa zmieniany, więc nie na nim polegamy.
export const MIN_PASSWORD_LENGTH = 8;

export type AuthErrorLike = { code?: string; status?: number; message?: string; name?: string } | null | undefined;

export const GENERIC_AUTH_ERROR = "Nie udało się. Spróbuj ponownie za chwilę.";
export const MISSING_CONFIG_ERROR =
  "Brak konfiguracji logowania: uzupełnij NEXT_PUBLIC_SUPABASE_URL i NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY w pliku .env.local i uruchom serwer od nowa.";

export function authErrorMessage(error: AuthErrorLike): string {
  switch (error?.code) {
    case "invalid_credentials":
      return "Nieprawidłowy e-mail lub hasło.";
    case "user_already_exists":
    case "email_exists":
      return "Konto z tym adresem e-mail już istnieje. Przejdź do zakładki „Zaloguj się”.";
    case "weak_password":
      return `Hasło jest za słabe lub za krótkie. Użyj co najmniej ${MIN_PASSWORD_LENGTH} znaków.`;
    case "email_not_confirmed":
      return "Adres e-mail nie jest jeszcze potwierdzony. Kliknij link z wiadomości, którą wysłaliśmy.";
  }

  // Pozostałe sytuacje. Przy logowaniu nigdy nie zdradzamy, czy dany e-mail ma konto (stąd jeden ogólny
  // komunikat dla złego loginu lub hasła powyżej); konkretniejsi jesteśmy tylko tam, gdzie nic nie ujawniamy.
  if (error?.code === "over_request_rate_limit" || error?.code === "over_email_send_rate_limit" || error?.status === 429) {
    return "Za dużo prób. Odczekaj chwilę i spróbuj ponownie.";
  }
  if (error?.code === "email_address_invalid" || error?.code === "validation_failed") {
    return "Podaj poprawny adres e-mail.";
  }
  if (error?.code === "signup_disabled") {
    return "Zakładanie nowych kont jest wyłączone.";
  }
  // Brak internetu albo niedostępny serwer logowania: biblioteka nie ma wtedy kodu, tylko nazwę błędu lub status 0.
  if (error?.name === "AuthRetryableFetchError" || error?.status === 0) {
    return "Brak połączenia z serwerem logowania. Sprawdź internet i spróbuj ponownie.";
  }
  return GENERIC_AUTH_ERROR;
}
