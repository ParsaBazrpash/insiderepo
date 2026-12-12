import type {
  Confidence,
  GraphEdge,
  GraphNode,
  SourceReference,
} from "@insiderepo/shared";
import {
  findDependencyCycles,
  GraphIndex,
  type DependencyCycle,
} from "./query";

export const IMPACT_LIMITATION =
  "Static impact analysis identifies potential effects through supported relationships. It does not guarantee runtime behavior.";

export type ImpactPathStep = {
  edgeId: string;
  from: string;
  to: string;
  kind: GraphEdge["kind"];
  confidence: Confidence;
  evidence: readonly SourceReference[];
};

export type ImpactedComponent = {
  nodeId: string;
  depth: number;
  direct: boolean;
  path: readonly string[];
  steps: readonly ImpactPathStep[];
  inCycle: boolean;
};

export type RelatedTestMatch =
  | "calls-selection"
  | "calls-impacted"
  | "imports-selection"
  | "imports-impacted"
  | "filename-convention";

export type RelatedTest = {
  nodeId: string;
  path?: string;
  match: RelatedTestMatch;
  confidence: Exclude<Confidence, "unresolved">;
  evidence: readonly SourceReference[];
};

export type ChangeImpactReport = {
  root: string;
  direct: readonly ImpactedComponent[];
  transitive: readonly ImpactedComponent[];
  cycles: readonly DependencyCycle[];
  relatedTests: readonly RelatedTest[];
  truncated: boolean;
  maxDepth: number;
  limitation: typeof IMPACT_LIMITATION;
};

export type ImpactResult = {
  root: string;
  impacted: readonly {
    nodeId: string;
    depth: number;
    path: readonly string[];
  }[];
  truncated: boolean;
};

const IMPACT_KINDS = new Set<GraphEdge["kind"]>([
  "imports",
  "dynamic-imports",
  "re-exports",
  "depends-on",
  "calls",
  "extends",
]);

export function analyzeChangeImpact(
  graph: { nodes: readonly GraphNode[]; edges: readonly GraphEdge[] },
  nodeId: string,
  options: { maxDepth?: number; maxResults?: number } = {},
): ImpactResult {
  const report = inspectChangeImpact(graph, nodeId, options);
  return {
    root: report.root,
    impacted: [...report.direct, ...report.transitive].map((item) => ({
      nodeId: item.nodeId,
      depth: item.depth,
      path: item.path,
    })),
    truncated: report.truncated,
  };
}

export function inspectChangeImpact(
  graph: { nodes: readonly GraphNode[]; edges: readonly GraphEdge[] },
  nodeId: string,
  options: { maxDepth?: number; maxResults?: number } = {},
): ChangeImpactReport {
  const maxDepth = clamp(options.maxDepth ?? 12, 1, 24);
  const maxResults = options.maxResults ?? 1_000;
  const index = GraphIndex.for(graph);
  const empty: ChangeImpactReport = {
    root: nodeId,
    direct: [],
    transitive: [],
    cycles: [],
    relatedTests: [],
    truncated: false,
    maxDepth,
    limitation: IMPACT_LIMITATION,
  };
  if (!index.nodesById.has(nodeId)) return empty;

  const visited = new Set([nodeId]);
  const queue: {
    id: string;
    depth: number;
    path: string[];
    steps: ImpactPathStep[];
  }[] = [{ id: nodeId, depth: 0, path: [nodeId], steps: [] }];
  const impacted: ImpactedComponent[] = [];
  const traversalCycles: DependencyCycle[] = [];
  let truncated = false;

  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const current = queue[cursor];
    if (!current || current.depth >= maxDepth) continue;
    const incoming = chooseIncoming(index.incoming.get(current.id) ?? []);
    for (const edge of incoming) {
      if (current.path.includes(edge.source)) {
        recordTraversalCycle(traversalCycles, current, edge);
        continue;
      }
      if (visited.has(edge.source)) continue;
      if (impacted.length >= maxResults) {
        truncated = true;
        break;
      }
      visited.add(edge.source);
      const step = toStep(edge);
      const next = {
        nodeId: edge.source,
        depth: current.depth + 1,
        direct: current.depth === 0,
        path: [...current.path, edge.source],
        steps: [...current.steps, step],
        inCycle: false,
      };
      impacted.push(next);
      queue.push({
        id: edge.source,
        depth: next.depth,
        path: [...next.path],
        steps: [...next.steps],
      });
    }
    if (truncated) break;
  }

  const cycles = mergeCycles(
    traversalCycles,
    findDependencyCycles(graph.edges).filter((cycle) =>
      cycle.nodeIds.some((id) => visited.has(id)),
    ),
  );
  const cycleNodes = new Set(cycles.flatMap((cycle) => cycle.nodeIds));
  const marked = impacted.map((item) => ({
    ...item,
    inCycle: cycleNodes.has(item.nodeId),
  }));
  return {
    root: nodeId,
    direct: marked.filter((item) => item.direct),
    transitive: marked.filter((item) => !item.direct),
    cycles,
    relatedTests: findRelatedTests(
      graph,
      nodeId,
      new Set(marked.map((item) => item.nodeId)),
    ),
    truncated,
    maxDepth,
    limitation: IMPACT_LIMITATION,
  };
}

function chooseIncoming(edges: readonly GraphEdge[]): GraphEdge[] {
  const chosen = new Map<string, GraphEdge>();
  for (const edge of edges) {
    if (!isImpactEdge(edge)) continue;
    const existing = chosen.get(edge.source);
    if (!existing || edge.id.localeCompare(existing.id) < 0)
      chosen.set(edge.source, edge);
  }
  return [...chosen.values()].sort((a, b) => a.source.localeCompare(b.source));
}

function isImpactEdge(edge: GraphEdge): boolean {
  return edge.confidence !== "unresolved" && IMPACT_KINDS.has(edge.kind);
}

function toStep(edge: GraphEdge): ImpactPathStep {
  return {
    edgeId: edge.id,
    from: edge.source,
    to: edge.target,
    kind: edge.kind,
    confidence: edge.confidence,
    evidence: edge.evidence,
  };
}

function recordTraversalCycle(
  cycles: DependencyCycle[],
  current: { path: readonly string[]; steps: readonly ImpactPathStep[] },
  edge: GraphEdge,
): void {
  const start = current.path.indexOf(edge.source);
  if (start < 0) return;
  const nodeIds = [...current.path.slice(start), edge.source].sort();
  const edgeIds = [
    ...current.steps.slice(start).map((step) => step.edgeId),
    edge.id,
  ].sort();
  cycles.push({ nodeIds: unique(nodeIds), edgeIds: unique(edgeIds) });
}

function mergeCycles(
  left: readonly DependencyCycle[],
  right: readonly DependencyCycle[],
): DependencyCycle[] {
  const merged = new Map<string, DependencyCycle>();
  for (const cycle of [...left, ...right]) {
    const key = cycle.nodeIds.join("\0");
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, {
        nodeIds: [...cycle.nodeIds].sort(),
        edgeIds: unique([...cycle.edgeIds].sort()),
      });
      continue;
    }
    existing.edgeIds = unique([...existing.edgeIds, ...cycle.edgeIds].sort());
  }
  return [...merged.values()].sort((a, b) =>
    a.nodeIds.join("\0").localeCompare(b.nodeIds.join("\0")),
  );
}

function findRelatedTests(
  graph: { nodes: readonly GraphNode[]; edges: readonly GraphEdge[] },
  rootId: string,
  impacted: ReadonlySet<string>,
): RelatedTest[] {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const results = new Map<string, RelatedTest>();
  for (const edge of graph.edges) {
    if (edge.confidence === "unresolved") continue;
    if (edge.kind !== "calls" && !isDependencyKind(edge.kind)) continue;
    const source = nodes.get(edge.source);
    if (!source?.path || !isTestPath(source.path)) continue;
    const touchesRoot = edge.target === rootId;
    const touchesImpacted = impacted.has(edge.target);
    if (!touchesRoot && !touchesImpacted) continue;
    const match: RelatedTestMatch =
      edge.kind === "calls"
        ? touchesRoot
          ? "calls-selection"
          : "calls-impacted"
        : touchesRoot
          ? "imports-selection"
          : "imports-impacted";
    const candidate: RelatedTest = {
      nodeId: source.id,
      ...(source.path ? { path: source.path } : {}),
      match,
      confidence: edge.confidence === "inferred" ? "inferred" : "verified",
      evidence: edge.evidence,
    };
    const existing = results.get(source.id);
    if (!existing || rank(candidate) > rank(existing))
      results.set(source.id, candidate);
  }

  const root = nodes.get(rootId);
  if (root?.path) {
    for (const candidatePath of conventionCandidates(root.path)) {
      const file = graph.nodes.find(
        (node) => node.kind === "file" && node.path === candidatePath,
      );
      if (!file || results.has(file.id)) continue;
      results.set(file.id, {
        nodeId: file.id,
        path: candidatePath,
        match: "filename-convention",
        confidence: "inferred",
        evidence: [],
      });
    }
  }
  return [...results.values()]
    .sort((a, b) => a.nodeId.localeCompare(b.nodeId))
    .slice(0, 50);
}

function rank(test: RelatedTest): number {
  if (test.match === "calls-selection" || test.match === "imports-selection")
    return test.confidence === "verified" ? 4 : 3;
  if (test.match === "calls-impacted" || test.match === "imports-impacted")
    return 2;
  return 1;
}

function isDependencyKind(kind: GraphEdge["kind"]): boolean {
  return (
    kind === "imports" ||
    kind === "dynamic-imports" ||
    kind === "re-exports" ||
    kind === "depends-on"
  );
}

export function isTestPath(filePath: string): boolean {
  return (
    /(?:^|\/)__tests__\//.test(filePath) ||
    /(?:^|\/)tests?\//.test(filePath) ||
    /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(filePath)
  );
}

function conventionCandidates(filePath: string): string[] {
  const separator = filePath.lastIndexOf("/");
  const directory = separator < 0 ? "." : filePath.slice(0, separator);
  const base = separator < 0 ? filePath : filePath.slice(separator + 1);
  const stem = base.replace(/\.[cm]?[jt]sx?$/, "");
  const extension = base.slice(stem.length);
  const prefix = directory === "." ? "" : `${directory}/`;
  return [
    `${prefix}${stem}.test${extension}`,
    `${prefix}${stem}.spec${extension}`,
    `${prefix}__tests__/${stem}${extension}`,
    `${prefix}__tests__/${stem}.test${extension}`,
  ];
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}
