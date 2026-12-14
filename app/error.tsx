"use client";

import Link from "next/link";
import { AccountMenu } from "./site-nav";

// Ekran błędu całej aplikacji: zwykły język, bez szczegółów technicznych (te idą tylko do konsoli). Można spróbować jeszcze raz.
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  console.warn("Błąd strony:", error.digest ?? error.message);
  return (
    <main className="app">
      <div className="panel state-box" role="alert">
        <h1 className="title">Coś poszło nie tak</h1>
        <p>Nie udało się wyświetlić tej strony. Twoje dane są bezpieczne. Spróbuj jeszcze raz, a jeśli błąd wraca, odśwież stronę albo wróć na początek.</p>
        <div className="state-actions">
          <button type="button" className="btn" onClick={reset}>
            Spróbuj ponownie
          </button>
          <Link href="/" prefetch={false} className="btn btn-ghost">
            Wróć na początek
          </Link>
          <AccountMenu withLogout={false} />
        </div>
      </div>
    </main>
  );
}
