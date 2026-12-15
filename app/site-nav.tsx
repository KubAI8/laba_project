"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PROFILE_UPDATED_EVENT, accountDisplay, type AccountDisplay } from "../lib/auth/display";
import ThemeToggle from "./theme-toggle";
import MotionToggle from "./motion-toggle";
import CommandPalette from "./command-palette";
import { useIsAdmin } from "./admin-context";
import { logout, openCommandPalette } from "./actions";
import { usePaletteShortcut } from "./palette-shortcut";

export type NavPage = "chat" | "history" | "profile" | "upload" | "triage" | "misje" | "briefings" | "panel";

// Dwa poziomy nawigacji. Poziom 1 to ten dok: wyłącznie STRONY aplikacji. Poziom 2 to tryby pracy wewnątrz czatu
// (Rozmowa, Analiza wiadomości, Podróż) — zakładki w chat.tsx. Dlatego tryb nazywa się „Rozmowa”, a nie „Czat”.
const LINKS: { page: NavPage; href: string; label: string; icon: string; title: string }[] = [
  { page: "chat", href: "/", label: "Czat", icon: "◈", title: "Czat z agentem (ostatnia rozmowa)" },
  { page: "history", href: "/history", label: "Historia", icon: "◷", title: "Zapisane rozmowy" },
  { page: "upload", href: "/upload", label: "Baza wiedzy", icon: "▤", title: "Dodaj dokument do bazy wiedzy" },
  { page: "triage", href: "/email-triage", label: "Triage", icon: "☰", title: "Posortuj maile i przygotuj szkice odpowiedzi" },
  { page: "misje", href: "/misje", label: "Misje", icon: "◎", title: "Zadania, które agent wykonuje od początku do końca" },
  { page: "briefings", href: "/briefings", label: "Briefingi", icon: "☼", title: "Poranne briefingi i notatki z webhooka" },
  { page: "panel", href: "/admin/dashboard", label: "Panel", icon: "⛨", title: "Panel administratora: wykresy, użytkownicy, bezpieczeństwo" },
];
// Te pozycje widzi tylko administrator (a serwer i tak sprawdza to na każdej z tych stron).
const ADMIN_ONLY: NavPage[] = ["upload", "panel"];
// Profil nie jest zwykłą pozycją doku: prowadzi do niego chip z avatarem i imieniem zalogowanej osoby (ProfileChip niżej).

// Menu „⚙”: narzędzia konta, a nie nawigacja — motyw i wylogowanie. Zamyka się po kliknięciu poza menu i klawiszem Escape.
// withLogout = false na ekranie logowania: to samo kółko ustawień (Motyw, Ruch), tylko bez przycisku wylogowania.
export function AccountMenu({ withLogout = true }: { withLogout?: boolean }) {
  const shortcut = usePaletteShortcut();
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

  return (
    <div className="row-menu account-menu" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="btn btn-ghost btn-small row-menu-button"
        aria-label="Konto i ustawienia"
        aria-haspopup="menu"
        aria-expanded={open}
        title={withLogout ? "Motyw, ruch i wylogowanie" : "Motyw i ruch"}
      >
        ⚙︎
      </button>
      {open && (
        <div className="row-menu-list account-menu-list" role="menu">
          {/* Paleta poleceń tylko po zalogowaniu (na ekranie logowania nie ma dokąd skakać). */}
          {withLogout && (
            <button
              type="button"
              role="menuitem"
              className="row-menu-item palette-menu-item"
              onClick={() => {
                setOpen(false);
                openCommandPalette();
              }}
            >
              Paleta poleceń
              <span className="palette-hint" aria-hidden="true">
                {shortcut}
              </span>
            </button>
          )}
          <div className="account-menu-row" role="none">
            <span className="profile-hint">Motyw</span>
            <ThemeToggle />
          </div>
          <div className="account-menu-row" role="none">
            <span className="profile-hint">Ruch</span>
            <MotionToggle />
          </div>
          {withLogout && (
            <div className="account-menu-row" role="none">
              <span className="profile-hint">Sesja</span>
              <button type="button" role="menuitem" onClick={logout} className="btn btn-ghost btn-small account-logout" title="Wyloguj">
                ⊘ Wyloguj
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Zalogowana osoba do doku: avatar z konta Google i samo imię — z profilu, a bez niego z Google albo z adresu e-mail (lib/auth/display.ts).
// To wyłącznie podpis w interfejsie: sesję czytamy lokalnie (getSession), a imię z własnego wiersza profilu klientem przeglądarki
// zalogowanej osoby (baza oddaje tylko jej wiersz, RLS). Po zmianie profilu (zdarzenie PROFILE_UPDATED_EVENT) czytamy od nowa.
function useSignedInAccount() {
  const [account, setAccount] = useState<AccountDisplay | null>(null);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        // Dok jest na każdej stronie, więc biblioteka Supabase ładuje się dopiero tu (po wyrenderowaniu), a nie razem ze stroną.
        const { createClient } = await import("../lib/auth/client");
        const supabase = createClient();
        const [{ data }, profile] = await Promise.all([
          supabase.auth.getSession(),
          supabase.from("user_profiles").select("name").maybeSingle(),
        ]);
        const name = typeof profile.data?.name === "string" ? profile.data.name : null;
        if (!cancelled) setAccount(accountDisplay(data.session?.user, name));
      } catch {
        // brak sieci albo bazy: dok zostaje z napisem „Profil”
      }
    };
    void load();
    window.addEventListener(PROFILE_UPDATED_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(PROFILE_UPDATED_EVENT, load);
    };
  }, []);
  return account;
}

// Chip profilu w doku: avatar (albo inicjał w pierścieniu) i imię; prowadzi do strony profilu i jego edycji.
function ProfileChip({ active }: { active: boolean }) {
  const account = useSignedInAccount();
  // Zdjęcie, które się nie wczyta (wygasły adres, błąd Google), zamieniamy na kółko z inicjałem — nigdy pusty, zepsuty obrazek.
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  const avatar = account?.avatar && account.avatar !== brokenSrc ? account.avatar : null;
  return (
    <Link
      href="/profile"
      prefetch={false}
      title={account?.title ?? "Profil i konto"}
      aria-current={active ? "page" : undefined}
      className={`btn btn-ghost btn-small nav-profile${active ? " nav-current" : ""}`}
    >
      {/* Zwykły znacznik img (adres z konta Google, tylko https). no-referrer: Google nie dostaje adresu naszej strony. */}
      {avatar ? (
        <img
          className="nav-avatar"
          src={avatar}
          alt=""
          width={24}
          height={24}
          referrerPolicy="no-referrer"
          onError={() => setBrokenSrc(avatar)}
        />
      ) : (
        <span className="nav-avatar nav-avatar-initial" aria-hidden="true">
          {account?.initial ?? "◎"}
        </span>
      )}
      <span className="nav-label">{account?.label ?? "Profil"}</span>
    </Link>
  );
}

// Jedna nawigacja dla wszystkich stron: te same przyciski w tej samej kolejności, a bieżąca strona jest podświetlona.
// Strony bez własnej pozycji w menu (np. asystent podróży) nie podświetlają nic.
export default function SiteNav({ current }: { current?: NavPage }) {
  const isAdmin = useIsAdmin();
  return (
    <nav className="header-actions" aria-label="Nawigacja">
      {LINKS.filter((link) => isAdmin || !ADMIN_ONLY.includes(link.page)).map((link) => (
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
      <ProfileChip active={current === "profile"} />
      <CommandPalette />
      <AccountMenu />
    </nav>
  );
}
