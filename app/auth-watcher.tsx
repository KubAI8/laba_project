"use client";

import { useEffect } from "react";

// Dwa zabezpieczenia przed „starymi danymi na ekranie po wylogowaniu”:
// 1) Przycisk „Wstecz” w niektórych przeglądarkach (pamięć stron bfcache) przywraca stronę wprost z pamięci, bez pytania serwera.
//    Zdarzenie pageshow z persisted=true wykrywa taki powrót; przeładowanie pyta serwer, a ten bez sesji odsyła na /login.
// 2) Wylogowanie w innej karcie (albo wygaśnięcie sesji) kończy się zdarzeniem SIGNED_OUT: ta karta też wraca na /login.
//
// Drugie zabezpieczenie potrzebuje biblioteki Supabase (ok. 100 KB), której strona powitalna nie potrzebuje do pierwszego widoku.
// Dlatego ładujemy ją dopiero przy pierwszym ruchu użytkownika (klik, klawisz, przewinięcie, dotyk) albo po MAX_WAIT_MS, co nastąpi wcześniej.
const MAX_WAIT_MS = 8000;
const WAKE_EVENTS = ["pointerdown", "keydown", "scroll", "touchstart"] as const;

export default function AuthWatcher() {
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", onPageShow);

    let unsubscribe = () => {};
    let stopped = false;
    let started = false;
    const start = async () => {
      if (started || stopped) return;
      started = true;
      clearTimeout(timer);
      WAKE_EVENTS.forEach((name) => window.removeEventListener(name, start));
      if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) return;
      const { createClient, goToLogin } = await import("../lib/auth/client");
      if (stopped) return;
      const { data } = createClient().auth.onAuthStateChange((event) => {
        if (event === "SIGNED_OUT" && !window.location.pathname.startsWith("/login")) {
          goToLogin();
        }
      });
      unsubscribe = () => data.subscription.unsubscribe();
    };
    const timer = setTimeout(start, MAX_WAIT_MS);
    WAKE_EVENTS.forEach((name) => window.addEventListener(name, start, { once: true, passive: true }));

    return () => {
      stopped = true;
      clearTimeout(timer);
      WAKE_EVENTS.forEach((name) => window.removeEventListener(name, start));
      window.removeEventListener("pageshow", onPageShow);
      unsubscribe();
    };
  }, []);

  return null;
}
