import Link from "next/link";
import { AccountMenu } from "./site-nav";

// Nie ma takiej strony: zwykłe wyjaśnienie i droga powrotna. Ustawienia (motyw, ruch) są pod ręką, jak na ekranie logowania.
export default function NotFound() {
  return (
    <main className="app">
      <div className="panel state-box">
        <h1 className="title">Nie ma takiej strony</h1>
        <p>Adres mógł się zmienić albo został wpisany z błędem. Wróć na początek i wybierz stronę z menu.</p>
        <div className="state-actions">
          <Link href="/" prefetch={false} className="btn">
            Wróć na początek
          </Link>
          <AccountMenu withLogout={false} />
        </div>
      </div>
    </main>
  );
}
