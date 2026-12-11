import type {
  GraphNode,
  GraphNodeKind,
  KnowledgeGraph,
} from "@insiderepo/shared";

export const SEARCH_KINDS = [
  "file",
  "directory",
  "function",
  "class",
  "interface",
  "type",
  "module",
  "api-endpoint",
] as const satisfies readonly GraphNodeKind[];

export type SearchKind = (typeof SEARCH_KINDS)[number];

export type SearchHit = {
  nodeId: string;
  kind: GraphNodeKind;
  name: string;
  path?: string;
  score: number;
};

type SearchRecord = {
  node: GraphNode;
  name: string;
  path: string;
};

export class GraphSearchIndex {
  private readonly records: readonly SearchRecord[];

  constructor(graph: Pick<KnowledgeGraph, "nodes">) {
    const kinds = new Set<string>(SEARCH_KINDS);
    this.records = graph.nodes
      .filter((node) => kinds.has(node.kind))
      .map((node) => ({
        node,
        name: node.name.toLowerCase(),
        path: (node.path ?? "").toLowerCase(),
      }))
      .sort((a, b) => a.node.id.localeCompare(b.node.id));
  }

  search(
    query: string,
    options: { kinds?: readonly SearchKind[]; limit?: number } = {},
  ): readonly SearchHit[] {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return [];
    const kinds = new Set<string>(options.kinds ?? SEARCH_KINDS);
    const limit = clamp(options.limit ?? 40, 1, 100);
    const hits: SearchHit[] = [];
    for (const record of this.records) {
      if (!kinds.has(record.node.kind)) continue;
      const score = scoreRecord(record, normalized);
      if (score === 0) continue;
      hits.push({
        nodeId: record.node.id,
        kind: record.node.kind,
        name: record.node.name,
        ...(record.node.path ? { path: record.node.path } : {}),
        score,
      });
    }
    hits.sort((a, b) => b.score - a.score || a.nodeId.localeCompare(b.nodeId));
    return hits.slice(0, limit);
  }
}

function scoreRecord(record: SearchRecord, query: string): number {
  if (record.name === query) return 100;
  if (record.name.startsWith(query)) return 80;
  if (record.name.includes(query)) return 60;
  if (record.path === query || record.path.endsWith(`/${query}`)) return 50;
  if (record.path.includes(query)) return 40;
  return 0;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}
