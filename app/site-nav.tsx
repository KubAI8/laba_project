"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createClient } from "../lib/auth/client";
import ThemeToggle from "./theme-toggle";

export type NavPage = "chat" | "history" | "profile" | "upload";

// Dwa poziomy nawigacji. Poziom 1 to ten dok: wyłącznie STRONY aplikacji. Poziom 2 to tryby pracy wewnątrz czatu
// (Rozmowa, Analiza wiadomości, Podróż) — zakładki w chat.tsx. Dlatego tryb nazywa się „Rozmowa”, a nie „Czat”.
const LINKS: { page: NavPage; href: string; label: string; icon: string; title: string }[] = [
  { page: "chat", href: "/", label: "Czat", icon: "💬", title: "Czat z agentem (ostatnia rozmowa)" },
  { page: "history", href: "/history", label: "Historia", icon: "🕘", title: "Zapisane rozmowy" },
  { page: "upload", href: "/upload", label: "Baza wiedzy", icon: "📚", title: "Dodaj dokument do bazy wiedzy" },
  { page: "profile", href: "/profile", label: "Profil", icon: "👤", title: "Co agent o Tobie pamięta" },
];

// Menu „⚙”: narzędzia konta, a nie nawigacja — motyw i wylogowanie. Zamyka się po kliknięciu poza menu i klawiszem Escape.
function AccountMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function handleLogout() {
    // signOut kasuje sesję (ciasteczka) i unieważnia ją w Supabase. Twarde przejście (nowy dokument, a nie nawigacja Next)
    // wyrzuca z pamięci przeglądarki rozmowę, historię i profil, a replace usuwa chronioną stronę z listy „Wstecz”.
    try {
      await createClient().auth.signOut();
    } finally {
      window.location.replace("/login");
    }
  }

  return (
    <div className="row-menu account-menu" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="btn btn-ghost btn-small row-menu-button"
        aria-label="Konto i ustawienia"
        aria-haspopup="menu"
        aria-expanded={open}
        title="Motyw i wylogowanie"
      >
        ⚙️
      </button>
      {open && (
        <div className="row-menu-list account-menu-list" role="menu">
          <div className="account-menu-row" role="none">
            <span className="profile-hint">Motyw</span>
            <ThemeToggle />
          </div>
          <button type="button" role="menuitem" onClick={handleLogout} className="row-menu-item row-menu-danger" title="Wyloguj">
            Wyloguj
          </button>
        </div>
      )}
    </div>
  );
}

// E-mail zalogowanej osoby do nagłówka. To wyłącznie podpis w interfejsie — o dostępie decyduje serwer,
// więc wystarczy lokalny odczyt sesji (getSession), bez zapytania do sieci. Przed odczytem pole jest puste.
function useSignedInEmail() {
  const [email, setEmail] = useState("");
  useEffect(() => {
    let cancelled = false;
    createClient()
      .auth.getSession()
      .then(({ data }) => {
        if (!cancelled) setEmail(data.session?.user.email ?? "");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return email;
}

// Jedna nawigacja dla wszystkich stron: te same przyciski w tej samej kolejności, a bieżąca strona jest podświetlona.
// Strony bez własnej pozycji w menu (np. asystent podróży) nie podświetlają nic.
export default function SiteNav({ current }: { current?: NavPage }) {
  const email = useSignedInEmail();
  return (
    <nav className="header-actions" aria-label="Nawigacja">
      {LINKS.map((link) => (
        <Link
          key={link.page}
          href={link.href}
          prefetch={false}
          title={link.title}
          aria-current={current === link.page ? "page" : undefined}
          className={`btn btn-ghost btn-small${current === link.page ? " nav-current" : ""}`}
        >
          <span className="nav-icon" aria-hidden="true">
            {link.icon}
          </span>
          <span className="nav-label">{link.label}</span>
        </Link>
      ))}
      {email && (
        <span className="nav-email" title={`Zalogowano jako ${email}`}>
          {email}
        </span>
      )}
      <AccountMenu />
    </nav>
  );
}
