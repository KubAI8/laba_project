"use client";

import { useEffect, useRef, useState } from "react";

export type RowMenuItem = {
  label: string;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  title?: string;
};

// Menu „⋯” na końcu wiersza: opcje rozwijają się pod przyciskiem, przy prawej krawędzi.
// Zamyka się po wyborze opcji, kliknięciu poza menu i klawiszem Escape.
// Opcjonalnie: własna ikona i podpowiedź przycisku oraz rozwijanie W GÓRĘ (menu przy dolnej krawędzi ekranu, np. w polu wpisywania).
export default function RowMenu({
  label,
  items,
  disabled,
  icon = "⋯",
  title = "Opcje",
  up = false,
}: {
  label: string;
  items: RowMenuItem[];
  disabled?: boolean;
  icon?: string;
  title?: string;
  up?: boolean;
}) {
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
    <div className="row-menu" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={disabled}
        className="btn btn-ghost btn-small row-menu-button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        title={title}
      >
        {icon}
      </button>
      {open && (
        <div className={`row-menu-list${up ? " row-menu-up" : ""}`} role="menu">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              title={item.title}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className={`row-menu-item${item.danger ? " row-menu-danger" : ""}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
