import type {
  AnalysisDiagnostic,
  Confidence,
  GraphEdge,
  GraphNode,
  KnowledgeGraph,
  SourceReference,
} from "@insiderepo/shared";
import { GraphIndex } from "./query";

export const CALL_PATH_LIMITATION =
  "These paths are statically discoverable call relationships. They are not observed runtime traces.";

export type CallStepStatus = "resolved" | "unresolved" | "unsupported";

export type CallPathStep = {
  from: string;
  to?: string;
  edgeId?: string;
  callee?: string;
  confidence: Confidence;
  status: CallStepStatus;
  evidence: readonly SourceReference[];
  message?: string;
};

export type StaticCallPath = {
  id: string;
  nodeIds: readonly string[];
  steps: readonly CallPathStep[];
  confidence: Confidence;
};

export type CallPathExploration = {
  root: string;
  isEntryPoint: boolean;
  paths: readonly StaticCallPath[];
  unresolved: readonly CallPathStep[];
  unsupported: readonly CallPathStep[];
  cyclesStopped: readonly CallPathStep[];
  truncated: boolean;
  maxDepth: number;
  limitation: typeof CALL_PATH_LIMITATION;
};

const START_KINDS = new Set<GraphNode["kind"]>([
  "function",
  "method",
  "module",
  "class",
]);

export function listCallStartNodes(
  graph: Pick<KnowledgeGraph, "nodes" | "edges" | "repository">,
): readonly GraphNode[] {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const ids = new Set<string>();
  for (const edge of graph.edges) {
    if (edge.kind === "entry-point" || edge.kind === "handles-route")
      ids.add(edge.kind === "entry-point" ? edge.target : edge.source);
  }
  const entries = new Set(graph.repository.entryPoints);
  for (const node of graph.nodes) {
    if (
      node.path &&
      entries.has(node.path) &&
      (node.kind === "function" ||
        node.kind === "method" ||
        node.kind === "module")
    )
      ids.add(node.id);
  }
  return [...ids]
    .flatMap((id) => {
      const node = nodes.get(id);
      return node && START_KINDS.has(node.kind) ? [node] : [];
    })
    .sort(
      (a, b) =>
        (a.path ?? "").localeCompare(b.path ?? "") ||
        a.name.localeCompare(b.name) ||
        a.id.localeCompare(b.id),
    );
}

export function exploreStaticCallPaths(
  graph: Pick<KnowledgeGraph, "nodes" | "edges" | "diagnostics" | "repository">,
  rootId: string,
  options: { maxDepth?: number; maxPaths?: number } = {},
): CallPathExploration {
  const maxDepth = clamp(options.maxDepth ?? 8, 1, 24);
  const maxPaths = clamp(options.maxPaths ?? 25, 1, 100);
  const index = GraphIndex.for(graph);
  const unresolved: CallPathStep[] = [];
  const cyclesStopped: CallPathStep[] = [];
  const seenUnresolved = new Set<string>();
  const seenCycles = new Set<string>();
  const paths: StaticCallPath[] = [];
  let truncated = false;

  const walk = (nodeId: string, pathNodes: string[], steps: CallPathStep[]) => {
    if (paths.length >= maxPaths) {
      truncated = true;
      return;
    }
    const outgoing = (index.outgoing.get(nodeId) ?? [])
      .filter((edge) => edge.kind === "calls")
      .sort((a, b) => a.id.localeCompare(b.id));
    const expandable: GraphEdge[] = [];
    for (const edge of outgoing) {
      if (edge.confidence === "unresolved") {
        if (!seenUnresolved.has(edge.id)) {
          seenUnresolved.add(edge.id);
          unresolved.push(unresolvedStep(edge));
        }
        continue;
      }
      if (pathNodes.includes(edge.target)) {
        if (!seenCycles.has(edge.id)) {
          seenCycles.add(edge.id);
          cyclesStopped.push({
            from: edge.source,
            to: edge.target,
            edgeId: edge.id,
            confidence: edge.confidence,
            status: "resolved",
            evidence: edge.evidence,
            message:
              "Traversal stopped at a repeated call so a cycle is not reported as a runtime loop.",
          });
        }
        continue;
      }
      if (steps.length >= maxDepth) {
        truncated = true;
        continue;
      }
      expandable.push(edge);
    }
    if (expandable.length === 0) {
      if (steps.length > 0) paths.push(toPath(pathNodes, steps));
      return;
    }
    for (const edge of expandable) {
      if (paths.length >= maxPaths) {
        truncated = true;
        return;
      }
      walk(
        edge.target,
        [...pathNodes, edge.target],
        [
          ...steps,
          {
            from: edge.source,
            to: edge.target,
            edgeId: edge.id,
            confidence: edge.confidence,
            status: "resolved",
            evidence: edge.evidence,
          },
        ],
      );
    }
  };

  if (index.nodesById.has(rootId)) walk(rootId, [rootId], []);
  const covered = new Set([rootId, ...paths.flatMap((path) => path.nodeIds)]);
  return {
    root: rootId,
    isEntryPoint: isEntryPoint(graph, rootId),
    paths,
    unresolved,
    unsupported: unsupportedCalls(graph, index, covered),
    cyclesStopped,
    truncated,
    maxDepth,
    limitation: CALL_PATH_LIMITATION,
  };
}

function unresolvedStep(edge: GraphEdge): CallPathStep {
  const callee =
    typeof edge.metadata?.specifier === "string"
      ? edge.metadata.specifier
      : undefined;
  return {
    from: edge.source,
    to: edge.target,
    edgeId: edge.id,
    ...(callee ? { callee } : {}),
    confidence: "unresolved",
    status: "unresolved",
    evidence: edge.evidence,
    message: callee
      ? `Call to '${callee}' has source syntax but no resolved local target.`
      : "Call target could not be resolved.",
  };
}

function toPath(
  nodeIds: readonly string[],
  steps: readonly CallPathStep[],
): StaticCallPath {
  return {
    id: nodeIds.join(">"),
    nodeIds,
    steps,
    confidence: weakest(steps),
  };
}

function weakest(steps: readonly CallPathStep[]): Confidence {
  if (steps.some((step) => step.confidence === "unresolved"))
    return "unresolved";
  if (steps.some((step) => step.confidence === "inferred")) return "inferred";
  return "verified";
}

function isEntryPoint(
  graph: Pick<KnowledgeGraph, "nodes" | "edges" | "repository">,
  nodeId: string,
): boolean {
  return listCallStartNodes(graph).some((node) => node.id === nodeId);
}

function unsupportedCalls(
  graph: Pick<KnowledgeGraph, "nodes" | "diagnostics">,
  index: GraphIndex,
  covered: ReadonlySet<string>,
): CallPathStep[] {
  const steps: CallPathStep[] = [];
  const coveredFiles = new Set<string>();
  for (const id of covered) {
    const node = index.nodesById.get(id);
    const file = node?.source?.file ?? node?.path;
    if (file) coveredFiles.add(file);
  }
  const nodesByFile = new Map<string, GraphNode[]>();
  const addToFile = (file: string | undefined, node: GraphNode) => {
    if (!file || !coveredFiles.has(file)) return;
    const list = nodesByFile.get(file) ?? [];
    list.push(node);
    nodesByFile.set(file, list);
  };
  for (const node of graph.nodes) {
    addToFile(node.path, node);
    if (node.source?.file !== node.path) addToFile(node.source?.file, node);
  }
  for (const diagnostic of graph.diagnostics) {
    if (
      diagnostic.code !== "call-unsupported" &&
      diagnostic.code !== "call-diagnostics-truncated"
    )
      continue;
    const file = diagnostic.source?.file ?? diagnostic.path;
    if (!file || !coveredFiles.has(file)) continue;
    const owner = ownerNode(nodesByFile.get(file) ?? [], diagnostic);
    if (!owner || !covered.has(owner)) continue;
    steps.push({
      from: owner,
      confidence: "unresolved",
      status: "unsupported",
      evidence: diagnostic.source ? [diagnostic.source] : [],
      message: diagnostic.message,
    });
  }
  return steps.sort((a, b) =>
    `${a.evidence[0]?.file ?? ""}:${a.evidence[0]?.line ?? 0}:${a.message ?? ""}`.localeCompare(
      `${b.evidence[0]?.file ?? ""}:${b.evidence[0]?.line ?? 0}:${b.message ?? ""}`,
    ),
  );
}

function ownerNode(
  candidates: readonly GraphNode[],
  diagnostic: AnalysisDiagnostic,
): string | undefined {
  const line = diagnostic.source?.line;
  if (line !== undefined) {
    const ranged = candidates
      .filter((node) => {
        if (!node.source) return false;
        if (
          node.kind !== "function" &&
          node.kind !== "method" &&
          node.kind !== "class"
        )
          return false;
        const end = node.source.endLine ?? node.source.line;
        return node.source.line <= line && end >= line;
      })
      .sort((a, b) => span(a) - span(b) || a.id.localeCompare(b.id));
    if (ranged[0]) return ranged[0].id;
  }
  return candidates.find((node) => node.kind === "module")?.id;
}

function span(node: GraphNode): number {
  if (!node.source) return Number.POSITIVE_INFINITY;
  return (node.source.endLine ?? node.source.line) - node.source.line;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}
