"use client";

import type { ArchitectureComparison } from "@insiderepo/graph";
import { GitCompare, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { GraphCanvas } from "./graph-canvas";
import type { GraphProjection } from "../../lib/graph-view";

export function ArchitectureCompare({
  repository,
  inputSource,
  comparison,
  pending,
  error,
  onCompare,
  onSelectNode,
}: {
  repository: string;
  inputSource: "demo" | "local" | "github";
  comparison?: ArchitectureComparison;
  pending: boolean;
  error?: string;
  onCompare: (base: string, head: string) => void;
  onSelectNode: (id: string) => void;
}) {
  const [base, setBase] = useState("HEAD~1");
  const [head, setHead] = useState("HEAD");
  const supported = inputSource === "local" && repository.length > 0;
  const projection = comparison ? comparisonProjection(comparison) : undefined;
  return (
    <div className="insight-panel">
      <header className="insight-header">
        <GitCompare size={18} />
        <div>
          <h2>Architecture comparison</h2>
          <p>
            Compare two Git revisions by re-analyzing archived trees. Repository
            code is not checked out or executed. Differences are static graph
            changes, not a guarantee of runtime behavior.
          </p>
        </div>
      </header>
      {!supported ? (
        <p className="insight-note">
          Revision comparison needs a local Git working tree. The bundled demo
          and public GitHub downloads are snapshots without Git history.
        </p>
      ) : (
        <form
          className="compare-form"
          onSubmit={(event) => {
            event.preventDefault();
            onCompare(base.trim(), head.trim());
          }}
        >
          <label>
            Base revision
            <input
              value={base}
              onChange={(event) => setBase(event.target.value)}
              aria-label="Base Git revision"
            />
          </label>
          <label>
            Head revision
            <input
              value={head}
              onChange={(event) => setHead(event.target.value)}
              aria-label="Head Git revision"
            />
          </label>
          <button
            className="button button--primary button--small"
            type="submit"
            disabled={pending}
          >
            {pending ? (
              <LoaderCircle size={14} className="spin" />
            ) : (
              <GitCompare size={14} />
            )}
            Compare revisions
          </button>
        </form>
      )}
      {error && <p className="insight-note insight-note--error">{error}</p>}
      {comparison && (
        <>
          <p className="insight-note">{comparison.limitation}</p>
          <div className="compare-summary">
            <ChangeList
              title="Added files"
              items={comparison.addedFiles.map(labelOf)}
            />
            <ChangeList
              title="Removed files"
              items={comparison.removedFiles.map(labelOf)}
            />
            <ChangeList
              title="Added symbols"
              items={comparison.addedSymbols.map(labelOf)}
            />
            <ChangeList
              title="Removed symbols"
              items={comparison.removedSymbols.map(labelOf)}
            />
            <ChangeList
              title="Changed dependencies"
              items={comparison.changedDependencies.map(
                (change) =>
                  `${change.name}: +${change.addedTargets.length} / -${change.removedTargets.length}`,
              )}
            />
            <ChangeList
              title="New relationships"
              items={comparison.addedRelationships.map(
                (change) =>
                  `${change.sourceName} ${change.kind} ${change.targetName} (${change.confidence})`,
              )}
            />
            <ChangeList
              title="Removed relationships"
              items={comparison.removedRelationships.map(
                (change) =>
                  `${change.sourceName} ${change.kind} ${change.targetName} (${change.confidence})`,
              )}
            />
            <ChangeList
              title="New circular dependencies"
              items={comparison.introducedCycles.map((cycle) =>
                cycle.nodeIds.join(" → "),
              )}
            />
          </div>
          {comparison.truncated && (
            <p className="insight-note">
              The change diagram is capped at 180 nodes. The lists above remain
              complete.
            </p>
          )}
          {projection && projection.nodes.length > 0 && (
            <div className="compare-canvas">
              <GraphCanvas
                projection={projection}
                onSelectNode={onSelectNode}
                onSelectEdge={() => undefined}
                onToggleGroup={() => undefined}
                expandedGroups={new Set()}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}

function labelOf(change: {
  name: string;
  path?: string;
  kind: string;
}): string {
  return `${change.kind} ${change.path ?? change.name}`;
}

function ChangeList({
  title,
  items,
}: {
  title: string;
  items: readonly string[];
}) {
  return (
    <section>
      <h3>
        {title} <span>{items.length}</span>
      </h3>
      {items.length === 0 ? (
        <p>None discovered.</p>
      ) : (
        <ul>
          {items.slice(0, 12).map((item) => (
            <li key={item}>{item}</li>
          ))}
          {items.length > 12 && <li>{items.length - 12} more</li>}
        </ul>
      )}
    </section>
  );
}

function comparisonProjection(
  comparison: ArchitectureComparison,
): GraphProjection {
  const nodeMarks = new Map<
    string,
    "added" | "removed" | "changed" | "impact" | "related-test" | "path"
  >();
  for (const node of comparison.projection.nodes) {
    const change = node.metadata?.change;
    if (change === "added" || change === "removed" || change === "changed")
      nodeMarks.set(node.id, change);
  }
  const cycleNodeIds = new Set(
    comparison.introducedCycles.flatMap((cycle) => cycle.nodeIds),
  );
  return {
    nodes: comparison.projection.nodes,
    edges: comparison.projection.edges,
    truncated: comparison.truncated,
    totalCandidates: comparison.projection.nodes.length,
    cycleNodeIds,
    nodeMarks,
    notice: comparison.limitation,
  };
}
