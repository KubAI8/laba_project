import Link from "next/link";

export type AdminPage = "dashboard" | "users" | "security";

const LINKS: { page: AdminPage; href: string; label: string }[] = [
  { page: "dashboard", href: "/admin/dashboard", label: "Wykresy" },
  { page: "users", href: "/admin/users", label: "Użytkownicy" },
  { page: "security", href: "/admin/security", label: "Bezpieczeństwo" },
];

// Wspólne menu panelu: te same zakładki na trzech stronach (wygląd jak zakładki w czacie), bieżąca podświetlona.
export default function AdminNav({ current }: { current: AdminPage }) {
  return (
    <nav className="tabs" aria-label="Panel administratora">
      {LINKS.map((link) => (
        <Link
          key={link.page}
          href={link.href}
          prefetch={false}
          aria-current={current === link.page ? "page" : undefined}
          className={`btn btn-ghost btn-small${current === link.page ? " nav-current" : ""}`}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
