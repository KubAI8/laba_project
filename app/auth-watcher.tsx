"use client";

import { useEffect } from "react";
import { createClient } from "../lib/auth/client";

// Dwa zabezpieczenia przed „starymi danymi na ekranie po wylogowaniu”:
// 1) Przycisk „Wstecz” w niektórych przeglądarkach (pamięć stron bfcache) przywraca stronę wprost z pamięci, bez pytania serwera.
//    Zdarzenie pageshow z persisted=true wykrywa taki powrót; przeładowanie pyta serwer, a ten bez sesji odsyła na /login.
// 2) Wylogowanie w innej karcie (albo wygaśnięcie sesji) kończy się zdarzeniem SIGNED_OUT: ta karta też wraca na /login.
export default function AuthWatcher() {
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", onPageShow);

    let unsubscribe = () => {};
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
      const { data } = createClient().auth.onAuthStateChange((event) => {
        if (event === "SIGNED_OUT" && !window.location.pathname.startsWith("/login")) {
          window.location.replace("/login");
        }
      });
      unsubscribe = () => data.subscription.unsubscribe();
    }

    return () => {
      window.removeEventListener("pageshow", onPageShow);
      unsubscribe();
    };
  }, []);

  return null;
}
