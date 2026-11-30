import { redirect } from "next/navigation";
import { getUser } from "../../lib/auth/user";
import { DEFAULT_AFTER_LOGIN, safeNextPath } from "../../lib/auth/redirect";
import LoginForm from "./login-form";

export const metadata = { title: "Logowanie · Studio Nova" };

// Jedyna strona dostępna bez konta. Kto jest już zalogowany (sprawdza serwer), od razu trafia tam, dokąd szedł (albo do czatu).
// ?next= to dane z paska przeglądarki — przechodzą przez safeNextPath, więc prowadzą tylko do stron tej aplikacji.
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const next = safeNextPath((await searchParams).next) ?? DEFAULT_AFTER_LOGIN;
  if (await getUser()) redirect(next);
  return <LoginForm next={next} />;
}
