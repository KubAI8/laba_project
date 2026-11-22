import { SIGNAL_BARS, constellationLayout, linkWidth, signalBars } from "../lib/constellation";
import type { KnowledgeSource } from "../lib/knowledge-sources";

const WIDTH = 240;
const HEIGHT = 120;

// Źródła odpowiedzi jako konstelacja: odpowiedź w środku, dokumenty wokół, grubość linii = podobieństwo. Numery węzłów odpowiadają
// numerom na liście pod spodem (to ona niesie treść, a wykres jest dla oka — dlatego czytnik ekranu dostaje krótki opis).
export default function Constellation({ sources }: { sources: KnowledgeSource[] }) {
  const nodes = constellationLayout(sources.length, WIDTH, HEIGHT);
  const description = `Źródła odpowiedzi: ${sources.map((source) => `${source.tytul} ${source.procent}%`).join(", ")}`;
  return (
    <svg className="kb-constellation" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={description}>
      {nodes.map((node, i) => (
        <line key={`link-${i}`} className="kb-link" x1={WIDTH / 2} y1={HEIGHT / 2} x2={node.x} y2={node.y} strokeWidth={linkWidth(sources[i].procent)} pathLength={1} />
      ))}
      <circle className="kb-core" cx={WIDTH / 2} cy={HEIGHT / 2} r={7} />
      {nodes.map((node, i) => (
        <g key={`node-${i}`} className="kb-node">
          <title>{`${sources[i].tytul} · ${sources[i].procent}%`}</title>
          <circle cx={node.x} cy={node.y} r={9} />
          <text x={node.x} y={node.y} textAnchor="middle" dominantBaseline="central">
            {i + 1}
          </text>
        </g>
      ))}
    </svg>
  );
}

// Pięć kresek jak zasięg sieci: im wyższe podobieństwo, tym więcej zapalonych.
export function SignalBars({ procent }: { procent: number }) {
  const lit = signalBars(procent);
  return (
    <span className="kb-signal" role="img" aria-label={`Siła sygnału ${lit} z ${SIGNAL_BARS}`}>
      {Array.from({ length: SIGNAL_BARS }, (_, i) => (
        <i key={i} className={i < lit ? "on" : undefined} style={{ height: 4 + i * 3 }} />
      ))}
    </span>
  );
}
