"use client";

import type { KnowledgeQuery, KnowledgeSource } from "../lib/knowledge-sources";
import type { StepInfo } from "../lib/tool-detail";
import { thoughtGraph, type GraphStepInput } from "../lib/thought-graph";
import KnowledgeSources from "./knowledge-sources";
import ThoughtGraphView from "./thought-graph";
import { sourceLabel } from "../lib/source-label";

export type WebSource = { id: string; url: string; title?: string };

// Kolumna po prawej: kroki agenta i źródła OSTATNIEJ odpowiedzi (na żywo, gdy odpowiedź jeszcze powstaje).
// Starsze odpowiedzi zachowują własne kroki i źródła pod sobą — chowa się tylko kopia przy odpowiedzi pokazanej tutaj.
export default function AnswerPanel({
  steps,
  graphSteps = [],
  answering = false,
  stepInfos = [],
  queries,
  knowledgeSources,
  webSources,
  fetchedAt,
}: {
  steps: string[][];
  // Te same kroki w postaci surowej (nazwa, podpis, liczba wywołań) do grafu przebiegu; i-ty element to i-ty krok z `steps`.
  graphSteps?: GraphStepInput[];
  // Agent jeszcze pracuje nad odpowiedzią (węzeł „Odpowiedź” w grafie czeka).
  answering?: boolean;
  // Szczegóły kroków (lib/tool-detail.ts), i-ty element opisuje i-ty krok z `steps`: co zrobiło narzędzie i czy jeszcze trwa.
  stepInfos?: StepInfo[];
  queries: KnowledgeQuery[];
  knowledgeSources: KnowledgeSource[];
  webSources: WebSource[];
  fetchedAt?: string | number;
}) {
  const empty = steps.length === 0 && queries.length === 0 && knowledgeSources.length === 0 && webSources.length === 0;
  return (
    <aside className="panel side side-right" aria-label="Kroki i źródła ostatniej odpowiedzi">
      <h2 className="side-title">Kroki i źródła</h2>
      {empty ? (
        <p className="side-empty">Tu pojawią się kroki agenta i źródła jego ostatniej odpowiedzi.</p>
      ) : (
        <>
          {graphSteps.length > 0 && (
            <ThoughtGraphView
              graph={thoughtGraph(graphSteps, stepInfos.map((info) => info.running), answering)}
              steps={graphSteps}
              answering={answering}
            />
          )}
          {steps.length > 0 && (
            <ol className="panel-steps">
              {steps.map((tools, index) => (
                <li key={index} data-running={stepInfos[index]?.running ? "true" : undefined}>
                  <span className="tool-chip">
                    {index + 1}. {tools.join(" + ")}
                  </span>
                  {stepInfos[index]?.details.length ? <span className="step-detail">{stepInfos[index].details.join(" · ")}</span> : null}
                </li>
              ))}
            </ol>
          )}
          {queries.length > 0 && (
            <div className="panel-queries">
              <strong>Zapytania do bazy</strong>
              <ul>
                {queries.map((query, index) => (
                  <li key={index}>
                    „{query.pytanie}”
                    {query.ile ? <span className="msg-meta"> · ile: {query.ile}</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <KnowledgeSources sources={knowledgeSources} constellation />
          {webSources.length > 0 && (
            <div className="kb-sources">
              <strong>Źródła z internetu</strong>
              <ul>
                {webSources.map((source) => (
                  <li key={source.id}>
                    <a href={source.url} target="_blank" rel="noopener noreferrer">
                      {sourceLabel(source)}
                    </a>
                  </li>
                ))}
              </ul>
              {fetchedAt && <span className="msg-meta">pobrano: {new Date(fetchedAt).toLocaleString("pl-PL")}</span>}
            </div>
          )}
        </>
      )}
    </aside>
  );
}
