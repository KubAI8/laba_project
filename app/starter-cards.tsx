"use client";

import type { CSSProperties } from "react";
import { STARTER_CARDS } from "../lib/starter-cards";

// Holo-karty w pustej rozmowie: kliknięcie wstawia polecenie do pola wiadomości (nic nie wysyła). Karty wjeżdżają po kolei (CSS, --i).
export default function StarterCards({ onPick, disabled }: { onPick: (prompt: string) => void; disabled: boolean }) {
  return (
    <div className="starter-cards" role="group" aria-label="Przykładowe polecenia">
      {STARTER_CARDS.map((card, index) => (
        <button
          key={card.id}
          type="button"
          className={card.featured ? "starter-card starter-card-featured" : "starter-card"}
          style={{ "--i": index } as CSSProperties}
          disabled={disabled}
          onClick={() => onPick(card.prompt)}
          title="Wstaw polecenie do pola wiadomości"
        >
          <span className="starter-card-title">
            <span className="sigil" aria-hidden="true">
              {card.sigil}
            </span>{" "}
            {card.title}
          </span>
          <span className="starter-card-prompt">{card.prompt}</span>
          {card.hint && <span className="starter-card-hint">{card.hint}</span>}
        </button>
      ))}
    </div>
  );
}
