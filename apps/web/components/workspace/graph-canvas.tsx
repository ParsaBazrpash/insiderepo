"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  applyNodeChanges,
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  useReactFlow,
  type Edge,
  type Node,
  type NodeChange,
  type NodeProps,
} from "@xyflow/react";
import type { GraphNode } from "@insiderepo/shared";
import {
  Box,
  Braces,
  Boxes,
  CircleAlert,
  FileCode2,
  Folder,
  FunctionSquare,
  Globe2,
  Maximize2,
  Network,
  Package,
} from "lucide-react";
import type { GraphProjection, NodeMark } from "../../lib/graph-view";
import { layoutGraph } from "../../lib/graph-layout";

type CanvasNodeData = Record<string, unknown> & {
  graphNode: GraphNode;
  accent: string;
  cycle: boolean;
  expanded: boolean;
  relationshipCount: number;
  mark?: NodeMark;
};

const nodeTypes = { architectureNode: ArchitectureNode };
const FIT_VIEW_OPTIONS = { padding: 0.24, maxZoom: 1.05 };

export function GraphCanvas({
  projection,
  selectedNodeId,
  selectedEdgeId,
  expandedGroups,
  onSelectNode,
  onSelectEdge,
  onToggleGroup,
}: {
  projection: GraphProjection;
  selectedNodeId?: string;
  selectedEdgeId?: string;
  expandedGroups: ReadonlySet<string>;
  onSelectNode: (id: string) => void;
  onSelectEdge: (id: string) => void;
  onToggleGroup: (id: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [positioned, setPositioned] = useState<
    Awaited<ReturnType<typeof layoutGraph>>
  >([]);
  const [layoutPending, setLayoutPending] = useState(false);
  const [layoutError, setLayoutError] = useState<string>();

  useEffect(() => {
    let active = true;
    setLayoutPending(true);
    setLayoutError(undefined);
    void layoutGraph(projection.nodes, projection.edges)
      .then((result) => {
        if (active) setPositioned(result);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setPositioned([]);
        setLayoutError(
          cause instanceof Error ? cause.message : "Graph layout failed.",
        );
      })
      .finally(() => {
        if (active) setLayoutPending(false);
      });
    return () => {
      active = false;
    };
  }, [projection.nodes, projection.edges]);

  const connected = useMemo(() => {
    const edgeIds = new Set<string>();
    const nodeIds = new Set<string>();
    if (!selectedNodeId) return { edgeIds, nodeIds };
    nodeIds.add(selectedNodeId);
    for (const edge of projection.edges) {
      if (edge.source === selectedNodeId || edge.target === selectedNodeId) {
        edgeIds.add(edge.id);
        nodeIds.add(edge.source);
        nodeIds.add(edge.target);
      }
    }
    return { edgeIds, nodeIds };
  }, [projection.edges, selectedNodeId]);

  const flowNodes: Node<CanvasNodeData>[] = useMemo(() => {
    const degrees = new Map<string, number>();
    for (const edge of projection.edges) {
      degrees.set(edge.source, (degrees.get(edge.source) ?? 0) + 1);
      degrees.set(edge.target, (degrees.get(edge.target) ?? 0) + 1);
    }
    return positioned.map((node) => ({
      id: node.id,
      type: "architectureNode",
      position: node.position,
      width: node.width,
      height: node.height,
      selected: node.id === selectedNodeId,
      ariaLabel: markLabel(
        `${node.kind.replaceAll("-", " ")} ${node.name}${projection.cycleNodeIds.has(node.id) ? ", in dependency cycle" : ""}`,
        projection.nodeMarks.get(node.id),
      ),
      style: {
        width: node.width,
        height: node.height,
        opacity: selectedNodeId && !connected.nodeIds.has(node.id) ? 0.38 : 1,
      },
      data: {
        graphNode: node,
        accent: nodeAccent(node.kind),
        cycle: projection.cycleNodeIds.has(node.id),
        expanded: expandedGroups.has(node.id),
        relationshipCount: degrees.get(node.id) ?? 0,
        ...(projection.nodeMarks.get(node.id)
          ? { mark: projection.nodeMarks.get(node.id) }
          : {}),
      },
    }));
  }, [
    connected.nodeIds,
    expandedGroups,
    positioned,
    projection.cycleNodeIds,
    projection.edges,
    projection.nodeMarks,
    selectedNodeId,
  ]);
  // Local copy so drags and measured sizes apply; replaced whenever the
  // projection or selection produces new nodes.
  const [renderedNodes, setRenderedNodes] = useState(flowNodes);
  useEffect(() => setRenderedNodes(flowNodes), [flowNodes]);
  const onNodesChange = useCallback(
    (changes: NodeChange<Node<CanvasNodeData>>[]) =>
      setRenderedNodes((current) => applyNodeChanges(changes, current)),
    [],
  );

  const flowEdges: Edge[] = useMemo(
    () =>
      projection.edges.map((edge) => {
        const highlighted =
          connected.edgeIds.has(edge.id) || edge.id === selectedEdgeId;
        return {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          label: edge.kind.replaceAll("-", " "),
          selected: edge.id === selectedEdgeId,
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: highlighted ? "#818cf8" : edgeColor(edge.confidence),
          },
          style: {
            stroke: highlighted ? "#818cf8" : edgeColor(edge.confidence),
            strokeWidth: highlighted ? 2.2 : 1.25,
            strokeDasharray: edge.confidence === "verified" ? undefined : "5 5",
            opacity: selectedNodeId && !highlighted ? 0.22 : 0.82,
          },
          labelStyle: { fill: "var(--text-muted)", fontSize: 9 },
          labelBgStyle: { fill: "var(--surface-canvas)", fillOpacity: 0.88 },
          labelBgPadding: [4, 2] as [number, number],
          labelBgBorderRadius: 4,
        };
      }),
    [connected.edgeIds, projection.edges, selectedEdgeId, selectedNodeId],
  );

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) await document.exitFullscreen();
    else await containerRef.current.requestFullscreen();
  };

  // React Flow nodes are focusable but only report pointer clicks, so Enter
  // selects the focused node and Space also toggles a directory group.
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    if (!(event.target instanceof HTMLElement)) return;
    const element = event.target.closest<HTMLElement>(".react-flow__node");
    const id = element?.dataset.id;
    if (!id) return;
    event.preventDefault();
    const node = projection.nodes.find((candidate) => candidate.id === id);
    if (event.key === " " && node?.kind === "directory") onToggleGroup(id);
    else onSelectNode(id);
  };

  return (
    <div
      className="graph-canvas"
      ref={containerRef}
      data-testid="graph-canvas"
      onKeyDown={onKeyDown}
    >
      {layoutPending && (
        <div className="layout-status" role="status">
          <span className="spinner" /> Arranging graph…
        </div>
      )}
      {layoutError ? (
        <div className="canvas-empty" role="alert">
          <CircleAlert size={28} />
          <strong>The graph could not be arranged</strong>
          <span>{layoutError}</span>
        </div>
      ) : flowNodes.length === 0 && !layoutPending ? (
        <div className="canvas-empty">
          <Network size={28} />
          <strong>No relationships in this view</strong>
          <span>Try another mode or broaden the filters.</span>
        </div>
      ) : (
        <ReactFlow
          nodes={renderedNodes}
          onNodesChange={onNodesChange}
          edges={flowEdges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={FIT_VIEW_OPTIONS}
          minZoom={0.15}
          maxZoom={2}
          nodesDraggable
          onNodeClick={(_, node) => onSelectNode(node.id)}
          onNodeDoubleClick={(_, node) => {
            if (node.data.graphNode.kind === "directory")
              onToggleGroup(node.id);
          }}
          onEdgeClick={(_, edge) => onSelectEdge(edge.id)}
          onPaneClick={() => undefined}
          proOptions={{ hideAttribution: true }}
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={22}
            size={1}
            color="var(--canvas-dot)"
          />
          <FitViewOnLayout layout={positioned} />
          <Controls position="bottom-left" showInteractive={false} />
          <MiniMap
            pannable
            zoomable
            position="bottom-right"
            nodeColor={(node) =>
              typeof node.data.accent === "string"
                ? node.data.accent
                : "#818cf8"
            }
            maskColor="var(--minimap-mask)"
          />
        </ReactFlow>
      )}
      <button
        className="canvas-fullscreen icon-button"
        type="button"
        onClick={() => void toggleFullscreen()}
        aria-label="Toggle graph fullscreen"
        title="Fullscreen"
      >
        <Maximize2 size={16} />
      </button>
      {projection.truncated && (
        <div className="graph-limit-note">
          Showing {projection.nodes.length} of {projection.totalCandidates}{" "}
          nodes. Increase graph detail to see more.
        </div>
      )}
    </div>
  );
}

// Mode switches and directory expansion produce a new layout whose bounds
// differ from the previous viewport. Selection alone keeps the user's pan.
function FitViewOnLayout({ layout }: { layout: unknown }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void fitView(FIT_VIEW_OPTIONS);
    });
    return () => cancelAnimationFrame(frame);
  }, [fitView, layout]);
  return null;
}

function ArchitectureNode({ data, selected }: NodeProps<Node<CanvasNodeData>>) {
  const node = data.graphNode;
  const Icon = nodeIcon(node.kind);
  return (
    <div
      className={`architecture-node ${selected ? "architecture-node--selected" : ""} ${data.cycle ? "architecture-node--cycle" : ""} ${data.mark ? `architecture-node--${data.mark}` : ""}`}
    >
      <Handle type="target" position={Position.Left} />
      <span
        className="architecture-node__icon"
        style={{ color: data.accent, background: `${data.accent}18` }}
      >
        <Icon size={18} />
      </span>
      <span className="architecture-node__content">
        <strong>{node.name}</strong>
        <small>{node.path ?? node.kind.replaceAll("-", " ")}</small>
      </span>
      <span className="architecture-node__meta">
        {data.cycle && (
          <CircleAlert size={13} aria-label="In dependency cycle" />
        )}
        {data.mark && <em className="node-mark">{markText(data.mark)}</em>}
        {node.kind === "directory"
          ? data.expanded
            ? "−"
            : "+"
          : data.relationshipCount}
      </span>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

function markLabel(name: string, mark?: NodeMark): string {
  return mark ? `${name}, ${markText(mark)}` : name;
}

function markText(mark: NodeMark): string {
  if (mark === "impact") return "potential impact";
  if (mark === "related-test") return "related test";
  if (mark === "path") return "static path";
  return mark;
}

function nodeIcon(kind: GraphNode["kind"]) {
  if (kind === "repository") return Boxes;
  if (kind === "directory") return Folder;
  if (kind === "file" || kind === "module") return FileCode2;
  if (kind === "function" || kind === "method") return FunctionSquare;
  if (kind === "class" || kind === "interface" || kind === "type")
    return Braces;
  if (kind === "api-endpoint") return Globe2;
  if (kind === "external-package") return Package;
  if (kind === "unresolved-reference") return CircleAlert;
  return Box;
}

function nodeAccent(kind: GraphNode["kind"]) {
  if (kind === "repository") return "#818cf8";
  if (kind === "directory") return "#60a5fa";
  if (kind === "api-endpoint") return "#34d399";
  if (kind === "function" || kind === "method") return "#a78bfa";
  if (kind === "class" || kind === "interface" || kind === "type")
    return "#f59e0b";
  if (kind === "external-package") return "#94a3b8";
  if (kind === "unresolved-reference") return "#f87171";
  return "#22d3ee";
}

function edgeColor(confidence: "verified" | "inferred" | "unresolved") {
  if (confidence === "inferred") return "#f59e0b";
  if (confidence === "unresolved") return "#ef4444";
  return "#64748b";
}
