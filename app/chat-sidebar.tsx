"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { SidebarItem } from "../lib/sidebar";

// Tytuł rozmowy nadaje model dopiero po wysłaniu odpowiedzi, więc po jej zakończeniu odczytujemy listę drugi raz kilka sekund później.
const LATE_REFRESH_MS = 6000;
// Pasek jest widoczny tylko na szerokim ekranie (patrz CSS); na wąskim nie pobieramy listy na próżno.
const WIDE_QUERY = "(min-width: 1180px)";

// Historia rozmów po lewej stronie czatu: bieżąca jest podświetlona, kliknięcie otwiera inną, a zmiana nazwy i usuwanie zostają na /history.
// `refreshKey` rośnie za każdym razem, gdy agent skończy odpowiedź.
export default function ChatSidebar({ currentId, refreshKey }: { currentId: string; refreshKey: number }) {
  const [items, setItems] = useState<SidebarItem[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!window.matchMedia(WIDE_QUERY).matches) return;
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/conversations", { cache: "no-store" });
        const data = await response.json().catch(() => null);
        if (cancelled) return;
        if (response.ok && data?.ok) {
          setItems(data.conversations);
          setFailed(false);
        } else {
          setFailed(true);
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    }
    load();
    const late = refreshKey > 0 ? setTimeout(load, LATE_REFRESH_MS) : undefined;
    return () => {
      cancelled = true;
      if (late) clearTimeout(late);
    };
  }, [refreshKey]);

  return (
    <aside className="panel side side-left" aria-label="Historia rozmów">
      <div className="side-head">
        <h2 className="side-title">Rozmowy</h2>
        <Link href="/history" prefetch={false} className="subtle" title="Zmiana nazwy i usuwanie rozmów">
          Zarządzaj ↗
        </Link>
      </div>
      {failed ? (
        <p className="side-empty">Nie udało się wczytać listy rozmów.</p>
      ) : items === null ? (
        <p className="side-empty">Wczytuję…</p>
      ) : items.length === 0 ? (
        <p className="side-empty">Brak zapisanych rozmów. Napisz pierwsze pytanie.</p>
      ) : (
        <ul className="side-list">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={`/?c=${item.id}`}
                prefetch={false}
                aria-current={item.id === currentId ? "page" : undefined}
                className={`history-item${item.id === currentId ? " side-item-current" : ""}`}
              >
                <span className="history-title">{item.title}</span>
                <span className="history-meta">{item.meta}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
