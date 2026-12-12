import ELK from "elkjs/lib/elk.bundled.js";
import type { GraphEdge, GraphNode } from "@insiderepo/shared";

const elk = new ELK();

export type PositionedGraphNode = GraphNode & {
  position: { x: number; y: number };
  width: number;
  height: number;
};

export async function layoutGraph(
  nodes: readonly GraphNode[],
  edges: readonly GraphEdge[],
  direction: "RIGHT" | "DOWN" = "RIGHT",
): Promise<readonly PositionedGraphNode[]> {
  if (nodes.length === 0) return [];
  const result = await elk.layout({
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": direction,
      "elk.spacing.nodeNode": "38",
      "elk.layered.spacing.nodeNodeBetweenLayers": "88",
      // NETWORK_SIMPLEX placement took over two minutes on 260-node module
      // projections; Brandes-Köpf lays out the same graph in about a second.
      "elk.layered.nodePlacement.strategy": "BRANDES_KOEPF",
      "elk.edgeRouting": "ORTHOGONAL",
    },
    children: nodes.map((node) => ({
      id: node.id,
      width:
        node.kind === "repository" || node.kind === "directory" ? 220 : 238,
      height: node.kind === "api-endpoint" ? 82 : 74,
    })),
    edges: edges.map((edge) => ({
      id: edge.id,
      sources: [edge.source],
      targets: [edge.target],
    })),
  });
  const byId = new Map(nodes.map((node) => [node.id, node]));
  return (result.children ?? []).flatMap((child) => {
    const node = byId.get(child.id);
    if (!node) return [];
    return [
      {
        ...node,
        position: { x: child.x ?? 0, y: child.y ?? 0 },
        width: child.width ?? 238,
        height: child.height ?? 74,
      },
    ];
  });
}
