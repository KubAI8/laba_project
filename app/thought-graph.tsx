import { GRAPH_WIDTH, graphSummary, nodeCaption, type GraphStepInput, type ThoughtGraph } from "../lib/thought-graph";

// Graf myślenia: przebieg ostatniej odpowiedzi jako schemat (lib/thought-graph.ts). To dekoracja dla oka — tę samą treść niesie lista
// kroków pod nim, a czytnik ekranu dostaje jedno zdanie podsumowania (role="img"). Stan węzła ma też kształt/obrys, nie tylko kolor:
// w toku pulsuje, oczekujący jest przerywany, gotowy pełny.
export default function ThoughtGraphView({ graph, steps, answering }: { graph: ThoughtGraph; steps: GraphStepInput[]; answering: boolean }) {
  return (
    <figure className="thought-graph">
      <svg viewBox={`0 0 ${GRAPH_WIDTH} ${graph.height}`} role="img" aria-label={graphSummary(steps, answering)}>
        {graph.edges.map((edge) => (
          <path key={edge.id} className="tg-edge" data-state={edge.state} d={edge.d} />
        ))}
        {graph.nodes.map((node) => (
          <g key={node.id} className="tg-node" data-kind={node.kind} data-tone={node.tone} data-state={node.state} transform={`translate(${node.x} ${node.y})`}>
            <circle r={node.kind === "tool" ? 8 : 10} />
            <text y={node.kind === "tool" ? 22 : 24} textAnchor="middle">
              {nodeCaption(node)}
            </text>
          </g>
        ))}
      </svg>
      {graph.hidden > 0 && <figcaption className="tg-hidden">+{graph.hidden} wcześniejszych kroków</figcaption>}
    </figure>
  );
}
