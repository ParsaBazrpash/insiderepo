"use client";

import {
  CALL_PATH_LIMITATION,
  GraphIndex,
  IMPACT_LIMITATION,
  exploreStaticCallPaths,
  inspectChangeImpact,
} from "@insiderepo/graph";
import type { GraphEdge, GraphNode, KnowledgeGraph } from "@insiderepo/shared";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Braces,
  ChevronRight,
  CircleAlert,
  FileCode2,
  GitBranch,
  Hash,
  Network,
  Route,
} from "lucide-react";
import { useMemo } from "react";
import { CodeViewer } from "./code-viewer";

export function NodeInspector({
  graph,
  sources,
  selectedNode,
  selectedEdge,
  onNavigate,
  onShowImpact,
  onShowPaths,
  impactDepth,
  callDepth,
  onImpactDepth,
  onCallDepth,
}: {
  graph: KnowledgeGraph;
  sources: Readonly<Record<string, string>>;
  selectedNode?: GraphNode;
  selectedEdge?: GraphEdge;
  onNavigate: (id: string) => void;
  onShowImpact: (id: string) => void;
  onShowPaths: (id: string) => void;
  impactDepth: number;
  callDepth: number;
  onImpactDepth: (depth: number) => void;
  onCallDepth: (depth: number) => void;
}) {
  const index = useMemo(() => GraphIndex.for(graph), [graph]);
  const relationshipNodeId =
    selectedNode?.kind === "file" &&
    selectedNode.path &&
    index.nodesById.has(`module:${selectedNode.path}`)
      ? `module:${selectedNode.path}`
      : selectedNode?.id;
  const impact = useMemo(
    () =>
      relationshipNodeId
        ? inspectChangeImpact(graph, relationshipNodeId, {
            maxDepth: impactDepth,
            maxResults: 50,
          })
        : undefined,
    [graph, relationshipNodeId, impactDepth],
  );
  const selectedId = selectedNode?.id;
  const calls = useMemo(
    () =>
      selectedId
        ? exploreStaticCallPaths(graph, selectedId, {
            maxDepth: callDepth,
            maxPaths: 8,
          })
        : undefined,
    [graph, selectedId, callDepth],
  );
  if (!selectedNode && !selectedEdge)
    return (
      <aside className="node-inspector node-inspector--empty">
        <Network size={24} />
        <strong>Inspect the architecture</strong>
        <p>
          Select a node or relationship to see source evidence, dependencies,
          and potential impact.
        </p>
      </aside>
    );
  if (selectedEdge)
    return (
      <EdgeInspector
        graph={graph}
        sources={sources}
        edge={selectedEdge}
        onNavigate={onNavigate}
      />
    );

  if (!selectedNode || !relationshipNodeId || !impact || !calls) return null;
  const node = selectedNode;
  const dependencies = index.directDependencies(relationshipNodeId);
  const dependents = index.reverseDependencies(relationshipNodeId);
  const symbols = node.path
    ? graph.nodes.filter(
        (candidate) =>
          candidate.path === node.path &&
          ["function", "method", "class", "interface", "type"].includes(
            candidate.kind,
          ),
      )
    : [];
  // Directories have no source, and an API endpoint's `path` is its route.
  const sourcePath =
    node.source?.file ??
    (node.kind === "file" || node.kind === "module" ? node.path : undefined);
  const source = sourcePath ? sources[sourcePath] : undefined;

  return (
    <aside className="node-inspector" aria-label="Selected node inspector">
      <div className="inspector-scroll">
        <span className="eyebrow">{node.kind.replaceAll("-", " ")}</span>
        <div className="inspector-title">
          <span className="inspector-title__icon">
            <Braces size={19} />
          </span>
          <div>
            <h2>{node.name}</h2>
            <p>{node.path ?? sourcePath ?? "Repository-level entity"}</p>
          </div>
        </div>
        <div className="inspector-pills">
          {node.language && <span>{node.language}</span>}
          {node.framework && <span>{node.framework}</span>}
          {node.source && <span>Ln {node.source.line}</span>}
        </div>
        <div className="inspector-stats">
          <div>
            <ArrowUpRight size={14} />
            <span>Dependencies</span>
            <b>{dependencies.length}</b>
          </div>
          <div>
            <ArrowDownLeft size={14} />
            <span>Dependents</span>
            <b>{dependents.length}</b>
          </div>
          <button
            type="button"
            onClick={() => onShowImpact(relationshipNodeId)}
          >
            <GitBranch size={14} />
            <span>Impact</span>
            <b>{impact.direct.length + impact.transitive.length}</b>
          </button>
        </div>

        {sourcePath && (
          <section className="inspector-section">
            <h3>
              <FileCode2 size={14} /> Source
            </h3>
            {source ? (
              <CodeViewer
                code={source}
                file={sourcePath}
                highlightLine={node.source?.line}
              />
            ) : (
              <div className="inspector-empty">
                <CircleAlert size={15} /> No preview for this file. Previews
                cover up to 200 analyzed source files and 2.5 MB per analysis.
              </div>
            )}
          </section>
        )}

        {symbols.length > 0 && (
          <InspectorList
            title="Symbols"
            icon={<Hash size={14} />}
            items={symbols}
            onNavigate={onNavigate}
          />
        )}
        {dependencies.length > 0 && (
          <InspectorList
            title="Dependencies"
            icon={<ArrowUpRight size={14} />}
            items={dependencies}
            onNavigate={onNavigate}
          />
        )}
        {dependents.length > 0 && (
          <InspectorList
            title="Dependents"
            icon={<ArrowDownLeft size={14} />}
            items={dependents}
            onNavigate={onNavigate}
          />
        )}
        <section className="inspector-section impact-summary">
          <h3>
            <GitBranch size={14} /> Potential change impact
          </h3>
          <p>{IMPACT_LIMITATION}</p>
          <label className="depth-field">
            Traversal depth
            <input
              type="number"
              min={1}
              max={12}
              value={impactDepth}
              aria-label="Impact traversal depth"
              onChange={(event) => onImpactDepth(Number(event.target.value))}
            />
          </label>
          <p>
            {impact.direct.length} direct and {impact.transitive.length}{" "}
            transitive dependents
            {impact.truncated ? " (truncated)" : ""}.
          </p>
          <ImpactPaths
            graph={graph}
            items={[...impact.direct, ...impact.transitive].slice(0, 8)}
            onNavigate={onNavigate}
          />
          {impact.cycles.length > 0 && (
            <p>
              {impact.cycles.length} circular dependency group
              {impact.cycles.length === 1 ? "" : "s"} intersect this traversal
              and were not expanded forever.
            </p>
          )}
          {impact.relatedTests.length > 0 && (
            <div className="related-tests">
              <strong>Related tests</strong>
              {impact.relatedTests.slice(0, 6).map((test) => (
                <button
                  type="button"
                  key={test.nodeId}
                  onClick={() => onNavigate(test.nodeId)}
                >
                  {test.path ?? test.nodeId}
                  <small>
                    {test.match} · {test.confidence}
                    {test.evidence[0]
                      ? ` · ${test.evidence[0].file}:${test.evidence[0].line}`
                      : ""}
                  </small>
                </button>
              ))}
            </div>
          )}
          <button
            className="button button--secondary button--small"
            type="button"
            onClick={() => onShowImpact(relationshipNodeId)}
          >
            Highlight impact <ChevronRight size={14} />
          </button>
        </section>
        <section className="inspector-section">
          <h3>
            <Route size={14} /> Static call paths
          </h3>
          <p>{CALL_PATH_LIMITATION}</p>
          <label className="depth-field">
            Call depth
            <input
              type="number"
              min={1}
              max={12}
              value={callDepth}
              aria-label="Call path depth"
              onChange={(event) => onCallDepth(Number(event.target.value))}
            />
          </label>
          {calls.paths.length === 0 &&
            calls.unresolved.length === 0 &&
            calls.unsupported.length === 0 && (
              <p>No supported static calls start at this selection.</p>
            )}
          {calls.paths.slice(0, 6).map((path, pathIndex) => (
            <p key={path.id}>
              Path {pathIndex + 1} · {path.confidence} ·{" "}
              {path.nodeIds
                .map((id) => index.nodesById.get(id)?.name ?? id)
                .join(" → ")}
            </p>
          ))}
          {calls.unresolved.slice(0, 4).map((step) => (
            <p key={`${step.edgeId ?? step.callee}`}>
              Unresolved call{step.callee ? ` ${step.callee}` : ""}
              {step.evidence[0]
                ? ` at ${step.evidence[0].file}:${step.evidence[0].line}`
                : ""}
            </p>
          ))}
          {calls.unsupported.slice(0, 4).map((step) => (
            <p
              key={`${step.message ?? "unsupported"}:${step.evidence[0]?.line ?? 0}`}
            >
              Unsupported call
              {step.evidence[0]
                ? ` at ${step.evidence[0].file}:${step.evidence[0].line}`
                : ""}
              . {step.message}
            </p>
          ))}
          <button
            className="button button--secondary button--small"
            type="button"
            onClick={() => onShowPaths(node.id)}
          >
            Open call paths <ChevronRight size={14} />
          </button>
        </section>
      </div>
    </aside>
  );
}

function ImpactPaths({
  graph,
  items,
  onNavigate,
}: {
  graph: KnowledgeGraph;
  items: readonly {
    nodeId: string;
    depth: number;
    direct: boolean;
    steps: readonly {
      kind: string;
      confidence: string;
      evidence: readonly { file: string; line: number; column: number }[];
    }[];
  }[];
  onNavigate: (id: string) => void;
}) {
  if (items.length === 0)
    return <p>No supported dependents within this depth.</p>;
  return (
    <div className="inspector-list">
      {items.map((item) => {
        const target = graph.nodes.find((node) => node.id === item.nodeId);
        const evidence = item.steps[0]?.evidence[0];
        return (
          <button
            type="button"
            key={item.nodeId}
            onClick={() => onNavigate(item.nodeId)}
          >
            <span>
              <b>
                {target?.name ?? item.nodeId} ·{" "}
                {item.direct ? "direct" : `depth ${item.depth}`}
              </b>
              <small>
                {item.steps
                  .map((step) => `${step.kind} (${step.confidence})`)
                  .join(" → ")}
                {evidence
                  ? ` · ${evidence.file}:${evidence.line}:${evidence.column}`
                  : ""}
              </small>
            </span>
            <ChevronRight size={13} />
          </button>
        );
      })}
    </div>
  );
}

function EdgeInspector({
  graph,
  sources,
  edge,
  onNavigate,
}: {
  graph: KnowledgeGraph;
  sources: Readonly<Record<string, string>>;
  edge: GraphEdge;
  onNavigate: (id: string) => void;
}) {
  const nodes = GraphIndex.for(graph).nodesById;
  const sourceNode = nodes.get(edge.source);
  const targetNode = nodes.get(edge.target);
  const evidence = edge.evidence[0];
  const code = evidence ? sources[evidence.file] : undefined;
  return (
    <aside
      className="node-inspector"
      aria-label="Selected relationship inspector"
    >
      <div className="inspector-scroll">
        <span className="eyebrow">RELATIONSHIP</span>
        <div className="inspector-title">
          <span className="inspector-title__icon">
            <Route size={19} />
          </span>
          <div>
            <h2>{edge.kind.replaceAll("-", " ")}</h2>
            <p>{edge.provenance.replaceAll("-", " ")}</p>
          </div>
        </div>
        <div
          className={`confidence-badge confidence-badge--${edge.confidence}`}
        >
          {edge.confidence}
        </div>
        <div className="relationship-route">
          <button type="button" onClick={() => onNavigate(edge.source)}>
            <b>{sourceNode?.name ?? edge.source}</b>
            <small>{sourceNode?.path}</small>
          </button>
          <ArrowUpRight size={16} />
          <button type="button" onClick={() => onNavigate(edge.target)}>
            <b>{targetNode?.name ?? edge.target}</b>
            <small>{targetNode?.path}</small>
          </button>
        </div>
        {edge.evidence.map((item) => (
          <div
            className="evidence-row"
            key={`${item.file}:${item.line}:${item.column}`}
          >
            <FileCode2 size={13} />
            <code>
              {item.file}:{item.line}:{item.column}
            </code>
          </div>
        ))}
        {evidence && code && (
          <section className="inspector-section">
            <h3>
              <FileCode2 size={14} /> Source evidence
            </h3>
            <CodeViewer
              code={code}
              file={evidence.file}
              highlightLine={evidence.line}
            />
          </section>
        )}
      </div>
    </aside>
  );
}

function InspectorList({
  title,
  icon,
  items,
  onNavigate,
}: {
  title: string;
  icon: React.ReactNode;
  items: readonly GraphNode[];
  onNavigate: (id: string) => void;
}) {
  return (
    <section className="inspector-section">
      <h3>
        {icon}
        {title}
        <span>{items.length}</span>
      </h3>
      <div className="inspector-list">
        {items.slice(0, 20).map((item) => (
          <button
            type="button"
            key={item.id}
            onClick={() => onNavigate(item.id)}
          >
            <span>
              <b>{item.name}</b>
              <small>{item.path ?? item.kind}</small>
            </span>
            <ChevronRight size={13} />
          </button>
        ))}
      </div>
    </section>
  );
}
