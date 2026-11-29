// Graf myślenia w prawej kolumnie (NEXUS 2100): przebieg odpowiedzi jako schemat — PYTANIE → kroki z narzędziami (kilka narzędzi
// w jednym kroku to gałęzie obok siebie) → ODPOWIEDŹ. Liczone z prawdziwych kroków ostatniej odpowiedzi (lib/tool-labels.ts i
// lib/tool-detail.ts), niczego nie wymyśla. Czysty układ we współrzędnych SVG, rysuje go app/thought-graph.tsx.
import { toolTone, type SynapseTone } from "./neural-field.ts";
import { plural } from "./run-stats.ts";

export const GRAPH_WIDTH = 240;
export const ROW_HEIGHT = 58;
export const TOP_PAD = 22;
// Tyle ostatnich kroków pokazujemy; starsze skraca licznik „+N wcześniej” (długi łańcuch nie rozpycha kolumny).
export const MAX_ROWS = 7;
// Tyle gałęzi w jednym kroku; reszta wchodzi do licznika w ostatniej (w kroku bywa kilka narzędzi naraz).
export const MAX_BRANCH = 3;

export type GraphStepInput = { name: string; label: string; count: number }[];
export type NodeKind = "question" | "tool" | "answer";
export type NodeState = "done" | "running" | "pending";
export type GraphNode = { id: string; kind: NodeKind; label: string; tone: SynapseTone; state: NodeState; count: number; x: number; y: number };
export type GraphEdge = { id: string; from: string; to: string; d: string; state: NodeState };
export type ThoughtGraph = { nodes: GraphNode[]; edges: GraphEdge[]; height: number; hidden: number };

// Krzywa Béziera od dołu węzła do góry następnego (pionowe styczne, więc gałęzie rozchodzą się łagodnie).
export function edgePath(x1: number, y1: number, x2: number, y2: number): string {
  const mid = (y1 + y2) / 2;
  return `M ${x1} ${y1} C ${x1} ${mid}, ${x2} ${mid}, ${x2} ${y2}`;
}

// `running[i]` — czy i-ty krok jeszcze trwa; `answering` — agent jeszcze pisze/pracuje (węzeł odpowiedzi czeka).
export function thoughtGraph(steps: GraphStepInput[], running: boolean[], answering: boolean): ThoughtGraph {
  const hidden = Math.max(0, steps.length - MAX_ROWS);
  const shown = steps.slice(hidden);
  const center = GRAPH_WIDTH / 2;
  const nodes: GraphNode[] = [{ id: "question", kind: "question", label: "Pytanie", tone: "ion", state: "done", count: 1, x: center, y: TOP_PAD }];
  const edges: GraphEdge[] = [];
  let previous = [nodes[0]];

  shown.forEach((step, offset) => {
    const index = hidden + offset;
    const y = TOP_PAD + (offset + 1) * ROW_HEIGHT;
    // Nadmiar gałęzi zlewa się w ostatni węzeł (jego licznik to suma wywołań), żeby wiersz się mieścił.
    const branches = step.length <= MAX_BRANCH ? step : [...step.slice(0, MAX_BRANCH - 1), mergeTools(step.slice(MAX_BRANCH - 1))];
    const state: NodeState = running[index] ? "running" : "done";
    const current = branches.map((tool, j): GraphNode => ({
      id: `s${index}-${j}`,
      kind: "tool",
      label: tool.label,
      tone: toolTone(tool.name),
      state,
      count: tool.count,
      x: (GRAPH_WIDTH * (j + 1)) / (branches.length + 1),
      y,
    }));
    for (const to of current) for (const from of previous) edges.push({ id: `${from.id}>${to.id}`, from: from.id, to: to.id, d: edgePath(from.x, from.y + 9, to.x, to.y - 9), state });
    nodes.push(...current);
    previous = current;
  });

  const answerY = TOP_PAD + (shown.length + 1) * ROW_HEIGHT;
  const answer: GraphNode = { id: "answer", kind: "answer", label: "Odpowiedź", tone: "ion", state: answering ? "pending" : "done", count: 1, x: center, y: answerY };
  for (const from of previous) edges.push({ id: `${from.id}>answer`, from: from.id, to: "answer", d: edgePath(from.x, from.y + 9, center, answerY - 9), state: answer.state });
  nodes.push(answer);
  return { nodes, edges, height: answerY + TOP_PAD, hidden };
}

// Podpis pod węzłem: skrócony (węzły stoją gęsto), z licznikiem wywołań, gdy narzędzie poszło więcej niż raz.
export function nodeCaption(node: Pick<GraphNode, "label" | "count" | "kind">, max = 12): string {
  const text = node.label.length > max ? `${node.label.slice(0, max - 1).trimEnd()}…` : node.label;
  return node.kind === "tool" && node.count > 1 ? `${text} ×${node.count}` : text;
}

function mergeTools(tools: GraphStepInput): GraphStepInput[number] {
  return { name: tools[0].name, label: `+${tools.length}`, count: tools.reduce((sum, tool) => sum + tool.count, 0) };
}

// Opis dla czytników ekranu: graf jest dekoracją, a tekst niesie to samo, co lista kroków pod nim (tylko krótko).
export function graphSummary(steps: GraphStepInput[], answering: boolean): string {
  if (steps.length === 0) return "Brak kroków z narzędziami.";
  const calls = steps.reduce((sum, step) => sum + step.reduce((inner, tool) => inner + tool.count, 0), 0);
  const stepsText = `${steps.length} ${plural(steps.length, ["krok", "kroki", "kroków"])}`;
  const callsText = `${calls} ${plural(calls, ["wywołanie", "wywołania", "wywołań"])}`;
  return `Przebieg odpowiedzi: ${stepsText}, ${callsText} narzędzi${answering ? ", odpowiedź w toku" : ""}.`;
}
