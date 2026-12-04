import type { MissionSource } from "../../lib/run-mission";

// Sekcja „Źródła” wspólna dla misji: tylko strony, które naprawdę wróciły z wyszukiwania.
export default function MissionSources({ sources, emptyText }: { sources: MissionSource[]; emptyText: string }) {
  return (
    <>
      <h2 style={{ fontSize: 16 }}>Źródła</h2>
      {sources.length === 0 ? (
        <p className="warn">{emptyText}</p>
      ) : (
        <ol>
          {sources.map((source) => (
            <li key={source.url} style={{ overflowWrap: "anywhere" }}>
              <a href={source.url} target="_blank" rel="noopener noreferrer">
                {source.title}
              </a>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
