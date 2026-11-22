"use client";

import { useState } from "react";
import type { KnowledgeSource } from "../lib/knowledge-sources";
import Constellation, { SignalBars } from "./constellation";

// Źródła z bazy wiedzy pod odpowiedzią: tytuł dokumentu, podobieństwo w procentach i „Pokaż fragment” z dokładnym tekstem fragmentu.
// constellation: rysuje wykres źródeł (tylko prawa kolumna — pod odpowiedziami w czacie zostaje sama lista).
export default function KnowledgeSources({ sources, constellation = false }: { sources: KnowledgeSource[]; constellation?: boolean }) {
  const [open, setOpen] = useState<Set<number>>(new Set());
  if (sources.length === 0) return null;

  const toggle = (index: number) =>
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(index)) next.add(index);
      return next;
    });

  return (
    <div className="kb-sources">
      <strong>Źródła z bazy wiedzy</strong>
      {constellation && <Constellation sources={sources} />}
      <ul>
        {sources.map((source, index) => (
          <li key={`${source.tytul}-${index}`} className="kb-source">
            <div className="kb-source-head">
              <span>
                <span className="kb-index" aria-hidden="true">{index + 1}</span>
                {source.tytul} <span className="msg-meta">· podobieństwo {source.procent}%</span>
                <SignalBars procent={source.procent} />
              </span>
              <button type="button" className="btn btn-ghost btn-small" aria-expanded={open.has(index)} onClick={() => toggle(index)}>
                {open.has(index) ? "Ukryj fragment" : "Pokaż fragment"}
              </button>
            </div>
            {open.has(index) && <blockquote className="kb-fragment">{source.tresc}</blockquote>}
          </li>
        ))}
      </ul>
    </div>
  );
}
