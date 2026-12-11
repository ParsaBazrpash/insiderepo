"use client";

import { GraphIndex, analyzeChangeImpact } from "@insiderepo/graph";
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
}: {
  graph: KnowledgeGraph;
  sources: Readonly<Record<string, string>>;
  selectedNode?: GraphNode;
  selectedEdge?: GraphEdge;
  onNavigate: (id: string) => void;
  onShowImpact: (id: string) => void;
}) {
  const index = useMemo(() => new GraphIndex(graph), [graph]);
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

  const node = selectedNode!;
  const relationshipNodeId =
    node.kind === "file" &&
    node.path &&
    index.nodesById.has(`module:${node.path}`)
      ? `module:${node.path}`
      : node.id;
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
  const impact = analyzeChangeImpact(graph, relationshipNodeId, {
    maxDepth: 5,
    maxResults: 50,
  });
  const sourcePath = node.path ?? node.source?.file;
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
            <p>{sourcePath ?? "Repository-level entity"}</p>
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
            <b>{impact.impacted.length}</b>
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
                <CircleAlert size={15} /> Source preview was omitted by the
                response size limit.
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
        {impact.impacted.length > 0 && (
          <section className="inspector-section impact-summary">
            <h3>
              <GitBranch size={14} /> Potential change impact
            </h3>
            <p>
              {impact.impacted.length} graph entities may depend on this
              selection through supported static relationships.
            </p>
            <button
              className="button button--secondary button--small"
              type="button"
              onClick={() => onShowImpact(relationshipNodeId)}
            >
              Open impact graph <ChevronRight size={14} />
            </button>
          </section>
        )}
      </div>
    </aside>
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
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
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
