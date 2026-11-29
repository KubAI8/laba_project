import { STATUS_LABELS, type IdentityCard } from "../lib/profile-card";

const GAUGE_STEPS = [1, 2, 3, 4, 5];

// Karta tożsamości agenta (lib/profile-card.ts): kto jest operatorem, w jakiej roli mówi agent, jak absurdalnie, ile faktów i jak kompletny
// jest profil. Poziom absurdu i kompletność to mierniki z opisem tekstowym (role="img"), a status ma słowo, nie sam kolor.
export default function ProfileCard({ card }: { card: IdentityCard }) {
  return (
    <section className="id-card" aria-label="Karta pamięci agenta">
      <div className="id-card-avatar" aria-hidden="true">
        {card.initial}
      </div>
      <div className="id-card-body">
        <p className="id-card-kicker">Operator</p>
        <h2 className="id-card-name">{card.name ?? "Nieznany"}</h2>
        <p className="id-card-status" data-status={card.status}>
          Pamięć: {STATUS_LABELS[card.status]}
        </p>
      </div>
      <dl className="id-card-stats">
        <div>
          <dt>Persona</dt>
          <dd>{card.persona ?? "—"}</dd>
        </div>
        <div>
          <dt>Poziom absurdu</dt>
          <dd>
            {card.absurd === null ? (
              "—"
            ) : (
              <>
                <span className="id-gauge" role="img" aria-label={`Poziom absurdu ${card.absurd} z 5`}>
                  {GAUGE_STEPS.map((step) => (
                    <i key={step} className={step <= card.absurd! ? "on" : undefined} style={{ height: 6 + step * 2 }} />
                  ))}
                </span>
                {card.absurd}/5
              </>
            )}
          </dd>
        </div>
        <div>
          <dt>Inne fakty</dt>
          <dd>{card.facts}</dd>
        </div>
      </dl>
      <div className="id-card-meter">
        <span className="id-card-meter-label">
          Kompletność profilu: {card.set} z {card.total}
        </span>
        <span className="id-meter" role="img" aria-label={`Kompletność profilu: ${card.set} z ${card.total}`}>
          {card.slots.map((filled, index) => (
            <i key={index} className={filled ? "on" : undefined} />
          ))}
        </span>
      </div>
    </section>
  );
}
