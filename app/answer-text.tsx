"use client";

import { useEffect, useState } from "react";
import { parseAnswer, splitInline } from "../lib/answer-format";
import { DECODE_INTERVAL_MS, scramble, splitDecodeTail } from "../lib/decode";

// Odświeża glify co DECODE_INTERVAL_MS, dopóki odpowiedź się pisze; przy prefers-reduced-motion nie startuje wcale.
function useDecoding(live: boolean): boolean {
  const [active, setActive] = useState(false);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!live || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setActive(true);
    const timer = setInterval(() => setTick((tick) => tick + 1), DECODE_INTERVAL_MS);
    return () => {
      clearInterval(timer);
      setActive(false);
    };
  }, [live]);
  return live && active;
}

function Inline({ text }: { text: string }) {
  return splitInline(text).map((segment, i) =>
    segment.kind === "aside" ? (
      <em key={i} className="answer-aside">
        {segment.text}
      </em>
    ) : segment.kind === "bold" ? (
      <strong key={i}>{segment.text}</strong>
    ) : (
      segment.text
    ),
  );
}

// Tekst odpowiedzi agenta jako raport systemu: kategoria jako znacznik obok AGENT, szkic jako zwykły tekst,
// *didaskalia* przygaszoną kursywą, linia źródła w mono i status „Do sprawdzenia” z sygnałem needs_review.
// live = ta odpowiedź właśnie się pisze: koniec ostatniej linii jest „dekodowany” (glify dla oka, prawdziwy tekst dla czytników).
export default function AnswerText({ text, live = false }: { text: string; live?: boolean }) {
  const decoding = useDecoding(live);
  const { category, lines, review } = parseAnswer(text);
  // Dekodujemy tylko czoło treści — gdy pisze się już linia statusu, treść jest gotowa.
  const decodeLine = decoding && review === null ? lines.length - 1 : -1;
  return (
    <>
      {category && (
        <span className="answer-category" title="Kategoria wiadomości">
          <span aria-hidden="true">◈ </span>
          {category}
        </span>
      )}
      {category && lines.length > 0 && "\n"}
      {lines.map((line, index) => {
        const { stable, tail } = index === decodeLine ? splitDecodeTail(line.text) : { stable: line.text, tail: "" };
        return (
          <span key={index} className={line.kind === "source" ? "answer-source" : undefined}>
            <Inline text={stable} />
            {tail && (
              <>
                <span className="answer-decode" aria-hidden="true">
                  {scramble(tail)}
                </span>
                <span className="sr-only">{tail}</span>
              </>
            )}
            {index < lines.length - 1 && "\n"}
          </span>
        );
      })}
      {review && (
        <span className="answer-review" data-review={review.needsReview === null ? undefined : String(review.needsReview)}>
          {review.needsReview !== null && (
            <span className="answer-flag">
              <span aria-hidden="true">{review.needsReview ? "△ " : "✓ "}</span>
              {review.needsReview ? "Do weryfikacji" : "Bez weryfikacji"}
            </span>
          )}
          {review.note && <span className="answer-note">{review.note}</span>}
        </span>
      )}
    </>
  );
}
