"use client";

import Link from "next/link";
import ThemeToggle from "./theme-toggle";

export type NavPage = "chat" | "history" | "profile" | "upload";

const LINKS: { page: NavPage; href: string; label: string; title: string }[] = [
  { page: "chat", href: "/", label: "Czat", title: "Czat z agentem (ostatnia rozmowa)" },
  { page: "history", href: "/history", label: "Historia", title: "Zapisane rozmowy" },
  { page: "profile", href: "/profile", label: "Profil", title: "Co agent o Tobie pamięta" },
  { page: "upload", href: "/upload", label: "Baza wiedzy", title: "Dodaj dokument do bazy wiedzy" },
];

// Jedna nawigacja dla wszystkich stron: te same przyciski w tej samej kolejności, a bieżąca strona jest podświetlona.
// Strony bez własnej pozycji w menu (np. asystent podróży) nie podświetlają nic.
export default function SiteNav({ current }: { current?: NavPage }) {
  async function handleLogout() {
    await fetch("/api/logout", { method: "POST" });
    window.location.reload();
  }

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
          {link.label}
        </Link>
      ))}
      <ThemeToggle />
      <button type="button" onClick={handleLogout} className="btn btn-ghost btn-small" title="Wyloguj">
        Wyloguj
      </button>
    </nav>
  );
}
