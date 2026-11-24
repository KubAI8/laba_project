import { redirect } from "next/navigation";
import { getUser } from "../../lib/auth/user";
import LoginForm from "./login-form";

export const metadata = { title: "Logowanie · Studio Nova" };

// Jedyna strona dostępna bez konta. Kto jest już zalogowany (sprawdza serwer), od razu trafia do czatu.
export default async function LoginPage() {
  if (await getUser()) redirect("/");
  return <LoginForm />;
}
