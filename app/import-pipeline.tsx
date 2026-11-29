import { NODE_GLYPHS, NODE_STATE_TEXT, PIPELINE_LABELS, PIPELINE_STAGES, type NodeState } from "../lib/import-pipeline";

// Potok importu: trzy połączone węzły (lib/import-pipeline.ts). Linia łącząca jest zapalona, gdy dany etap został osiągnięty.
// Stan w czytnikach ekranu: tekst „Podział: gotowe”; sam postęp ogłasza komunikat role="status" w formularzu.
export default function ImportPipeline({ states }: { states: NodeState[] }) {
  return (
    <ol className="pipeline" aria-label="Etapy importu">
      {PIPELINE_STAGES.map((stage, index) => (
        <li key={stage} className="pipeline-step" data-state={states[index]}>
          <span className="pipeline-node" aria-hidden="true">
            {NODE_GLYPHS[states[index]]}
          </span>
          <span className="pipeline-label" aria-hidden="true">
            {PIPELINE_LABELS[stage]}
          </span>
          <span className="sr-only">
            {PIPELINE_LABELS[stage]}: {NODE_STATE_TEXT[states[index]]}
          </span>
        </li>
      ))}
    </ol>
  );
}
