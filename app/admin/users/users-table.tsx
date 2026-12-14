"use client";

import { useMemo, useState, useTransition } from "react";
import type { UserRow } from "../../../lib/admin-stats";
import { setBlocked } from "./actions";

// Tabela kont: wyszukiwanie po e-mailu, sortowanie, przyciski Zablokuj/Odblokuj z pytaniem o potwierdzenie. Dane liczy serwer;
// blokadę wykonuje akcja serwera (actions.ts), która sama sprawdza administratora — przeglądarka niczego nie rozstrzyga.
type SortKey = "tokens7" | "tokensToday" | "conversations" | "blockedAttempts" | "createdAt" | "lastSignIn" | "email";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "tokens7", label: "Zużycie tokenów (7 dni)" },
  { key: "tokensToday", label: "Zużycie tokenów (dziś)" },
  { key: "conversations", label: "Liczba rozmów" },
  { key: "blockedAttempts", label: "Zablokowane próby" },
  { key: "createdAt", label: "Data założenia" },
  { key: "lastSignIn", label: "Ostatnie logowanie" },
  { key: "email", label: "Adres e-mail" },
];

// Data i godzina krótko (dd.mm.rr, gg:mm), żeby tabela mieściła się na ekranie komputera bez przewijania.
const dateFormat = new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
const when = (iso: string | null) => (iso ? dateFormat.format(new Date(iso)) : "—");
const num = (value: number | null) => (value === null ? "brak danych" : value.toLocaleString("pl-PL"));

function compare(a: UserRow, b: UserRow, key: SortKey): number {
  if (key === "email") return a.email.localeCompare(b.email, "pl");
  if (key === "createdAt" || key === "lastSignIn") return (Date.parse(b[key] ?? "") || 0) - (Date.parse(a[key] ?? "") || 0);
  return (b[key] ?? -1) - (a[key] ?? -1);
}

export default function UsersTable({ rows }: { rows: UserRow[] }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("tokens7");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const shown = useMemo(() => {
    const wanted = query.trim().toLowerCase();
    return rows.filter((row) => !wanted || row.email.toLowerCase().includes(wanted)).sort((a, b) => compare(a, b, sort));
  }, [rows, query, sort]);

  function change(row: UserRow, block: boolean) {
    const question = block
      ? `Zablokować konto ${row.email}? Ta osoba nie będzie mogła korzystać z agenta.`
      : `Odblokować konto ${row.email}?`;
    if (!window.confirm(question)) return;
    startTransition(async () => {
      const result = await setBlocked(row.id, block);
      setMessage({ ok: result.ok, text: result.message });
    });
  }

  return (
    <section className="panel">
      <div className="admin-toolbar">
        <label className="admin-field">
          <span className="profile-hint">Szukaj po adresie e-mail</span>
          <input className="input" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="np. anna@" />
        </label>
        <label className="admin-field">
          <span className="profile-hint">Sortuj według</span>
          <select className="input" value={sort} onChange={(event) => setSort(event.target.value as SortKey)}>
            {SORTS.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {message && (
        <p className="login-status" data-access={message.ok ? "granted" : "failed"} role="status">
          {message.text}
        </p>
      )}
      <p className="profile-hint admin-scroll-hint">Tabela przewija się w bok: przesuń ją palcem, żeby zobaczyć wszystkie kolumny.</p>
      <div className="admin-table-scroll" tabIndex={0} role="region" aria-label="Tabela użytkowników (przewijana poziomo)">
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">E-mail</th>
              <th scope="col">Założone</th>
              <th scope="col">Ostatnie logowanie</th>
              <th scope="col">Rozmowy</th>
              <th scope="col">Tokeny 7 dni</th>
              <th scope="col">Tokeny dziś</th>
              <th scope="col">Zablok. próby (7 dni)</th>
              <th scope="col">Stan</th>
              <th scope="col">Akcja</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.id}>
                <th scope="row">{row.email}</th>
                <td>{when(row.createdAt)}</td>
                <td>{when(row.lastSignIn)}</td>
                <td>{num(row.conversations)}</td>
                <td>{num(row.tokens7)}</td>
                <td>{num(row.tokensToday)}</td>
                <td>{num(row.blockedAttempts)}</td>
                <td>
                  <span className="admin-state" data-blocked={row.blocked}>
                    {row.blocked ? "zablokowane" : "aktywne"}
                  </span>
                </td>
                <td>
                  {row.protectedAccount ? (
                    <span className="profile-hint">administrator</span>
                  ) : (
                    <button type="button" className="btn btn-ghost btn-small" disabled={pending} onClick={() => change(row, !row.blocked)}>
                      {row.blocked ? "Odblokuj" : "Zablokuj"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={9} className="profile-hint">
                  Brak kont pasujących do wyszukiwania.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="profile-hint">
        Kont: {shown.length.toLocaleString("pl-PL")} z {rows.length.toLocaleString("pl-PL")}.
      </p>
    </section>
  );
}
