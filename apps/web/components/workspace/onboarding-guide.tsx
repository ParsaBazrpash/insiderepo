"use client";

import { buildOnboardingGuide } from "@insiderepo/graph";
import type { KnowledgeGraph } from "@insiderepo/shared";
import { BookOpen, FileCode2 } from "lucide-react";
import { useMemo } from "react";

export function OnboardingGuideView({
  graph,
  onSelectNode,
}: {
  graph: KnowledgeGraph;
  onSelectNode: (id: string) => void;
}) {
  const guide = useMemo(() => buildOnboardingGuide(graph), [graph]);
  return (
    <article className="insight-panel" aria-label="Developer onboarding guide">
      <header className="insight-header">
        <BookOpen size={18} />
        <div>
          <h2>{guide.title}</h2>
          <p>{guide.disclaimer}</p>
        </div>
      </header>
      <section className="insight-section">
        <h3>Suggested reading order</h3>
        <ol className="reading-order">
          {guide.readingOrder.map((step) => (
            <li key={`${step.path ?? step.label}:${step.reason}`}>
              {step.nodeId ? (
                <button
                  type="button"
                  onClick={() => onSelectNode(step.nodeId ?? "")}
                >
                  {step.label}
                </button>
              ) : (
                <strong>{step.label}</strong>
              )}
              <span>{step.reason}</span>
            </li>
          ))}
        </ol>
      </section>
      {guide.sections.map((section) => (
        <section className="insight-section" key={section.id}>
          <h3>{section.title}</h3>
          <p>{section.summary}</p>
          {section.limitation && (
            <p className="insight-note">{section.limitation}</p>
          )}
          {section.items.length > 0 && (
            <ul className="insight-list">
              {section.items.map((item) => (
                <li
                  key={`${section.id}:${item.nodeId ?? item.path ?? item.label}`}
                >
                  <div>
                    <strong>{item.label}</strong>
                    <span>{item.detail}</span>
                    {item.path && (
                      <code>
                        <FileCode2 size={12} /> {item.path}
                        {item.evidence?.[0]
                          ? `:${item.evidence[0].line}:${item.evidence[0].column}`
                          : ""}
                      </code>
                    )}
                    {item.confidence && <em>{item.confidence}</em>}
                  </div>
                  {item.nodeId && (
                    <button
                      type="button"
                      onClick={() => onSelectNode(item.nodeId ?? "")}
                    >
                      Open {item.label}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </article>
  );
}
