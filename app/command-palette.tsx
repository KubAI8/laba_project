"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { PALETTE_EVENT, isSlashShortcut, moveIndex, paletteItems, type PaletteItem } from "../lib/palette";
import type { SidebarItem } from "../lib/sidebar";
import { nextTheme } from "../lib/theme";
import { nextMotion } from "../lib/motion";
import { applyMotion, applyTheme, readMotion, readTheme } from "./preferences";
import { logout, newConversationHref } from "./actions";
import { useIsAdmin } from "./admin-context";

// Paleta poleceń (Cmd/Ctrl + K): okno z polem, w którym wpisujesz polecenie albo tytuł rozmowy i skaczesz strzałkami + Enter.
// Wzorzec dostępności „combobox + listbox”: fokus zostaje w polu, a wybraną pozycję wskazuje aria-activedescendant. Okno jest
// renderowane w <body> (portal), bo nagłówek ma backdrop-filter, który zamknąłby okno „fixed” w sobie. Otwiera je skrót klawiaturowy
// albo zdarzenie z menu ⚙ i ze wskazówki pod polem wpisywania (osobnego przycisku w doku nie ma — zabierał miejsce pigułce stanu).
export default function CommandPalette() {
  const router = useRouter();
  const isAdmin = useIsAdmin();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [conversations, setConversations] = useState<SidebarItem[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const openRef = useRef(false); // aktualny stan okna dla nasłuchu skrótu, który dzięki temu jest podpięty raz
  openRef.current = open;

  const openPalette = useCallback(() => {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setQuery("");
    setActive(0);
    setOpen(true);
  }, []);
  const closePalette = useCallback(() => {
    setOpen(false);
    returnFocus.current?.focus();
  }, []);

  // Skrót klawiaturowy: Cmd/Ctrl + K otwiera i zamyka paletę na każdej stronie z dokiem (jeden nasłuch na cały czas życia komponentu).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (openRef.current) closePalette();
        else openPalette();
      } else if (
        !openRef.current &&
        isSlashShortcut({ key: event.key, ctrlKey: event.ctrlKey, metaKey: event.metaKey, altKey: event.altKey, target: event.target as HTMLElement | null })
      ) {
        event.preventDefault();
        openPalette();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openPalette, closePalette]);

  // Menu ⚙ i wskazówka pod polem wpisywania proszą o otwarcie zdarzeniem (openCommandPalette w app/actions.ts).
  useEffect(() => {
    window.addEventListener(PALETTE_EVENT, openPalette);
    return () => window.removeEventListener(PALETTE_EVENT, openPalette);
  }, [openPalette]);

  // Po otwarciu: fokus w polu i świeża lista rozmów (polecenia są od razu, rozmowy dochodzą po chwili).
  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const controller = new AbortController();
    fetch("/api/conversations", { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (data?.ok) setConversations(data.conversations as SidebarItem[]);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [open]);

  // Polecenie „Baza wiedzy” prowadzi do dodawania dokumentów, więc widzi je tylko administrator.
  const items = useMemo(
    () => paletteItems(conversations, query).filter((item) => item.id !== "knowledge" || isAdmin),
    [conversations, query, isAdmin],
  );
  const current = Math.min(active, Math.max(0, items.length - 1));

  useEffect(() => {
    if (open) document.getElementById(`palette-option-${current}`)?.scrollIntoView({ block: "nearest" });
  }, [open, current]);

  function run(item: PaletteItem) {
    closePalette();
    const action = item.action;
    switch (action.kind) {
      case "navigate":
        router.push(action.href);
        break;
      case "new-conversation":
        router.push(newConversationHref());
        break;
      case "theme":
        applyTheme(nextTheme(readTheme()));
        break;
      case "motion":
        applyMotion(nextMotion(readMotion()));
        break;
      case "logout":
        void logout();
        break;
    }
  }

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActive(moveIndex(current, event.key === "ArrowDown" ? 1 : -1, items.length));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const item = items[current];
      if (item) run(item);
    } else if (event.key === "Escape") {
      event.preventDefault();
      closePalette();
    } else if (event.key === "Tab") {
      event.preventDefault(); // fokus zostaje w oknie: jedyny element do wpisywania to pole
    }
  }

  return (
    <>
      {open &&
        createPortal(
          <div className="palette-backdrop" onMouseDown={closePalette}>
            <div className="palette" role="dialog" aria-modal="true" aria-label="Paleta poleceń" onMouseDown={(event) => event.stopPropagation()}>
              <div className="palette-input-row">
                <span className="palette-prompt" aria-hidden="true">
                  ›
                </span>
                <input
                  ref={inputRef}
                  className="palette-input"
                  type="text"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setActive(0);
                  }}
                  onKeyDown={onInputKeyDown}
                  placeholder="Wpisz polecenie albo tytuł rozmowy…"
                  role="combobox"
                  aria-expanded="true"
                  aria-controls="palette-list"
                  aria-autocomplete="list"
                  aria-activedescendant={items.length > 0 ? `palette-option-${current}` : undefined}
                  autoComplete="off"
                  spellCheck={false}
                />
                <kbd className="palette-esc" aria-hidden="true">
                  Esc
                </kbd>
              </div>
              <ul id="palette-list" className="palette-list" role="listbox" aria-label="Polecenia i rozmowy">
                {items.map((item, index) => (
                  <li
                    key={item.id}
                    id={`palette-option-${index}`}
                    role="option"
                    aria-selected={index === current}
                    className="palette-item"
                    onMouseMove={() => setActive(index)}
                    onClick={() => run(item)}
                  >
                    <span className="sigil" aria-hidden="true">
                      {item.sigil}
                    </span>
                    <span className="palette-label">{item.label}</span>
                    <span className="palette-hint">{item.hint ?? item.group}</span>
                  </li>
                ))}
                {items.length === 0 && (
                  <li className="palette-empty" role="presentation">
                    Brak wyników dla „{query.trim()}”
                  </li>
                )}
              </ul>
              <div className="palette-foot" aria-hidden="true">
                ↑↓ wybór · Enter uruchom · Esc zamknij
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
