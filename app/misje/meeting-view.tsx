import type { Meeting } from "../../lib/meeting";
import { EMPTY_SECTION_TEXT } from "../../lib/mission-texts";

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <>
      <h2 style={{ fontSize: 16 }}>{title}</h2>
      {items.length === 0 ? (
        <p className="subtle">{EMPTY_SECTION_TEXT}</p>
      ) : (
        <ul>
          {items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function MeetingView({ meeting }: { meeting: Meeting }) {
  return (
    <>
      <List title="Ustalenia" items={meeting.decisions} />
      <h2 style={{ fontSize: 16 }}>Zadania</h2>
      {meeting.tasks.length === 0 ? (
        <p className="subtle">{EMPTY_SECTION_TEXT}</p>
      ) : (
        <div className="mission-table-scroll">
          <table className="mission-table">
            <thead>
              <tr>
                <th scope="col">Kto</th>
                <th scope="col">Co</th>
                <th scope="col">Do kiedy</th>
              </tr>
            </thead>
            <tbody>
              {meeting.tasks.map((task, i) => (
                <tr key={i}>
                  <td>{task.who}</td>
                  <td>{task.what}</td>
                  <td>{task.due}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <List title="Pytania otwarte" items={meeting.questions} />
    </>
  );
}
