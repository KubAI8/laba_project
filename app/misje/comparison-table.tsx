import type { ComparisonTable } from "../../lib/comparison";
import { recommendationTitle } from "../../lib/mission-texts";

export default function ComparisonView({ table }: { table: ComparisonTable }) {
  return (
    <>
      <div className="mission-table-scroll">
        <table className="mission-table">
          <thead>
            <tr>
              <th scope="col">Kryterium</th>
              {table.companies.map((company) => (
                <th key={company} scope="col">
                  {company}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row) => (
              <tr key={row.criterion}>
                <th scope="row">{row.criterion}</th>
                {row.cells.map((cell, i) => (
                  <td key={i}>{cell ?? <span className="subtle">brak danych</span>}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.audience && <p className="subtle">Dla kogo wybieramy: {table.audience}</p>}
      {table.recommendation && (
        <p>
          <strong>{recommendationTitle(table.recommendation.company, table.recommendation.condition)}</strong>{" "}
          {table.recommendation.reason}
        </p>
      )}
      {table.notes.map((note) => (
        <p key={note} className="warn">
          {note}
        </p>
      ))}
    </>
  );
}
