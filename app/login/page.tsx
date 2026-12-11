import { redirect } from "next/navigation";
import { getUser } from "../../lib/auth/user";
import { DEFAULT_AFTER_LOGIN, safeNextPath } from "../../lib/auth/redirect";
import { oauthErrorMessage } from "../../lib/auth/errors";
import LoginForm from "./login-form";
import { PRODUCT_NAME } from "../../lib/landing";

export const metadata = { title: `Logowanie · ${PRODUCT_NAME}` };

// Jedyna strona dostępna bez konta. Kto jest już zalogowany (sprawdza serwer), od razu trafia tam, dokąd szedł (albo do czatu).
// ?next= to dane z paska przeglądarki — przechodzą przez safeNextPath, więc prowadzą tylko do stron tej aplikacji.
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const params = await searchParams;
  const next = safeNextPath(params.next) ?? DEFAULT_AFTER_LOGIN;
  if (await getUser()) redirect(next);
  // ?blad= ustawia trasa /auth/callback po nieudanym albo anulowanym logowaniu przez Google. Pokazujemy tylko komunikat z naszej listy.
  // ?konto=nowe (przycisk „Zacznij za darmo” na stronie powitalnej) otwiera od razu zakładanie konta.
  return <LoginForm next={next} oauthError={oauthErrorMessage(params.blad)} initialMode={params.konto === "nowe" ? "signup" : "login"} />;
}
