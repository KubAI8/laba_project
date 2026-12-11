// Bramka panelu administratora: zalogowana osoba z listy ADMIN_EMAILS, sprawdzana na serwerze (e-mail ze zweryfikowanej sesji).
// Wołana na początku KAŻDEJ strony panelu i KAŻDEJ akcji — przed odczytem czegokolwiek.
import { isAdminEmail } from "./admin-emails";
import { getUser, type AuthUser } from "./auth/user";

export async function getAdminUser(): Promise<AuthUser | null> {
  const user = await getUser();
  return user && isAdminEmail(user.email) ? user : null;
}
