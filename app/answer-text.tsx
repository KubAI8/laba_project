import { parseAnswer, splitInline } from "../lib/answer-format";

// Tekst odpowiedzi agenta jako raport systemu: kategoria jako znacznik obok AGENT, szkic jako zwykły tekst,
// *didaskalia* przygaszoną kursywą, linia źródła w mono i status „Do sprawdzenia” z sygnałem needs_review.
export default function AnswerText({ text }: { text: string }) {
  const { category, lines, review } = parseAnswer(text);
  return (
    <>
      {category && (
        <span className="answer-category" title="Kategoria wiadomości">
          <span aria-hidden="true">◈ </span>
          {category}
        </span>
      )}
      {category && lines.length > 0 && "\n"}
      {lines.map((line, index) => (
        <span key={index} className={line.kind === "source" ? "answer-source" : undefined}>
          {splitInline(line.text).map((segment, i) =>
            segment.kind === "aside" ? (
              <em key={i} className="answer-aside">
                {segment.text}
              </em>
            ) : segment.kind === "bold" ? (
              <strong key={i}>{segment.text}</strong>
            ) : (
              segment.text
            ),
          )}
          {index < lines.length - 1 && "\n"}
        </span>
      ))}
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
