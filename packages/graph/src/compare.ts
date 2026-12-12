import type {
  GraphEdge,
  GraphNode,
  GraphNodeKind,
  KnowledgeGraph,
  SourceReference,
} from "@insiderepo/shared";
import { findDependencyCycles, type DependencyCycle } from "./query";

export const COMPARE_LIMITATION =
  "Revision comparison diffs two static analysis graphs. It reports added and removed indexed files, symbols, and relationships. A uniquely named declaration that only shifts position in the same file is kept, not reported as removed. It does not describe runtime behavior or unparsed edits inside a function body.";

const FILE_KINDS = new Set<GraphNodeKind>(["file"]);
const SYMBOL_KINDS = new Set<GraphNodeKind>([
  "module",
  "function",
  "class",
  "interface",
  "type",
  "method",
  "api-endpoint",
]);
const DEPENDENCY_KINDS = new Set<GraphEdge["kind"]>([
  "imports",
  "dynamic-imports",
  "re-exports",
  "depends-on",
]);

export type SymbolChange = {
  id: string;
  kind: GraphNodeKind;
  name: string;
  path?: string;
  change: "added" | "removed";
};

export type RelationshipChange = {
  id: string;
  kind: GraphEdge["kind"];
  source: string;
  target: string;
  sourceName: string;
  targetName: string;
  change: "added" | "removed";
  confidence: GraphEdge["confidence"];
  evidence: readonly SourceReference[];
};

export type DependencyTargetChange = {
  nodeId: string;
  name: string;
};

export type DependencyChange = {
  nodeId: string;
  name: string;
  path?: string;
  addedTargets: readonly DependencyTargetChange[];
  removedTargets: readonly DependencyTargetChange[];
};

export type ArchitectureComparison = {
  baseLabel: string;
  headLabel: string;
  baseCommit?: string;
  headCommit?: string;
  addedFiles: readonly SymbolChange[];
  removedFiles: readonly SymbolChange[];
  addedSymbols: readonly SymbolChange[];
  removedSymbols: readonly SymbolChange[];
  changedDependencies: readonly DependencyChange[];
  addedRelationships: readonly RelationshipChange[];
  removedRelationships: readonly RelationshipChange[];
  introducedCycles: readonly DependencyCycle[];
  resolvedCycles: readonly DependencyCycle[];
  projection: {
    nodes: readonly GraphNode[];
    edges: readonly GraphEdge[];
  };
  truncated: boolean;
  limitation: typeof COMPARE_LIMITATION;
};

export function compareArchitectures(
  base: KnowledgeGraph,
  head: KnowledgeGraph,
  labels: {
    baseLabel: string;
    headLabel: string;
    baseCommit?: string;
    headCommit?: string;
  },
): ArchitectureComparison {
  const baseNodes = new Map(base.nodes.map((node) => [node.id, node]));
  const headNodes = new Map(head.nodes.map((node) => [node.id, node]));
  const addedFiles: SymbolChange[] = [];
  const removedFiles: SymbolChange[] = [];
  const addedSymbols: SymbolChange[] = [];
  const removedSymbols: SymbolChange[] = [];

  for (const node of head.nodes) {
    if (baseNodes.has(node.id)) continue;
    const change = toChange(node, "added");
    if (!change) continue;
    if (FILE_KINDS.has(node.kind)) addedFiles.push(change);
    else addedSymbols.push(change);
  }
  for (const node of base.nodes) {
    if (headNodes.has(node.id)) continue;
    const change = toChange(node, "removed");
    if (!change) continue;
    if (FILE_KINDS.has(node.kind)) removedFiles.push(change);
    else removedSymbols.push(change);
  }

  const symbols = reconcileMovedSymbols(addedSymbols, removedSymbols);
  const stableAddedSymbols = symbols.added;
  const stableRemovedSymbols = symbols.removed;
  const addedRelationships = relationshipChanges(base, head, "added");
  const removedRelationships = relationshipChanges(base, head, "removed");
  const changedDependencies = dependencyChanges(base, head);
  const baseCycles = new Map(
    findDependencyCycles(base.edges).map((cycle) => [
      cycle.nodeIds.join("\0"),
      cycle,
    ]),
  );
  const headCycles = findDependencyCycles(head.edges);
  const introducedCycles = headCycles.filter(
    (cycle) => !baseCycles.has(cycle.nodeIds.join("\0")),
  );
  const headCycleKeys = new Set(
    headCycles.map((cycle) => cycle.nodeIds.join("\0")),
  );
  const resolvedCycles = [...baseCycles.values()].filter(
    (cycle) => !headCycleKeys.has(cycle.nodeIds.join("\0")),
  );
  const { projection, truncated } = buildProjection(
    base,
    head,
    addedFiles,
    removedFiles,
    stableAddedSymbols,
    stableRemovedSymbols,
    changedDependencies,
    addedRelationships,
    removedRelationships,
    introducedCycles,
  );

  return {
    baseLabel: labels.baseLabel,
    headLabel: labels.headLabel,
    ...(labels.baseCommit ? { baseCommit: labels.baseCommit } : {}),
    ...(labels.headCommit ? { headCommit: labels.headCommit } : {}),
    addedFiles: sortChanges(addedFiles),
    removedFiles: sortChanges(removedFiles),
    addedSymbols: sortChanges(stableAddedSymbols),
    removedSymbols: sortChanges(stableRemovedSymbols),
    changedDependencies,
    addedRelationships,
    removedRelationships,
    introducedCycles,
    resolvedCycles,
    projection,
    truncated,
    limitation: COMPARE_LIMITATION,
  };
}

function toChange(
  node: GraphNode,
  change: "added" | "removed",
): SymbolChange | undefined {
  if (!FILE_KINDS.has(node.kind) && !SYMBOL_KINDS.has(node.kind))
    return undefined;
  return {
    id: node.id,
    kind: node.kind,
    name: node.name,
    ...(node.path ? { path: node.path } : {}),
    change,
  };
}

function reconcileMovedSymbols(
  added: readonly SymbolChange[],
  removed: readonly SymbolChange[],
): { added: SymbolChange[]; removed: SymbolChange[] } {
  const group = (changes: readonly SymbolChange[]) => {
    const groups = new Map<string, SymbolChange[]>();
    for (const change of changes) {
      const key = symbolKey(change);
      const list = groups.get(key) ?? [];
      list.push(change);
      groups.set(key, list);
    }
    return groups;
  };
  const addedByKey = group(added);
  const removedByKey = group(removed);
  const removedIds = new Set<string>();
  const addedIds = new Set<string>();
  for (const [key, candidates] of addedByKey) {
    const matches = removedByKey.get(key);
    const change = candidates[0];
    const match = matches?.[0];
    if (candidates.length !== 1 || matches?.length !== 1 || !change || !match)
      continue;
    addedIds.add(change.id);
    removedIds.add(match.id);
  }
  return {
    added: added.filter((change) => !addedIds.has(change.id)),
    removed: removed.filter((change) => !removedIds.has(change.id)),
  };
}

function symbolKey(change: SymbolChange): string {
  return `${change.kind}\0${change.path ?? ""}\0${change.name}`;
}

function relationshipChanges(
  base: KnowledgeGraph,
  head: KnowledgeGraph,
  change: "added" | "removed",
): RelationshipChange[] {
  const before = new Set(base.edges.map((edge) => edge.id));
  const after = new Map(head.edges.map((edge) => [edge.id, edge]));
  const sourceGraph = change === "added" ? head : base;
  const other = change === "added" ? before : new Set(after.keys());
  const names = new Map(
    [...base.nodes, ...head.nodes].map((node) => [node.id, node.name]),
  );
  return sourceGraph.edges
    .filter((edge) => !other.has(edge.id))
    .map((edge) => ({
      id: edge.id,
      kind: edge.kind,
      source: edge.source,
      target: edge.target,
      sourceName: names.get(edge.source) ?? edge.source,
      targetName: names.get(edge.target) ?? edge.target,
      change,
      confidence: edge.confidence,
      evidence: edge.evidence,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

function dependencyChanges(
  base: KnowledgeGraph,
  head: KnowledgeGraph,
): DependencyChange[] {
  const baseNodes = new Map(base.nodes.map((node) => [node.id, node]));
  const headNodes = new Map(head.nodes.map((node) => [node.id, node]));
  const names = new Map(
    [...base.nodes, ...head.nodes].map((node) => [node.id, node.name]),
  );
  const changes: DependencyChange[] = [];
  const baseTargets = dependencyTargets(base);
  const headTargets = dependencyTargets(head);
  const empty: ReadonlySet<string> = new Set();
  for (const [nodeId, headNode] of headNodes) {
    const baseNode = baseNodes.get(nodeId);
    if (!baseNode || !SYMBOL_KINDS.has(headNode.kind)) continue;
    const before = baseTargets.get(nodeId) ?? empty;
    const after = headTargets.get(nodeId) ?? empty;
    const addedTargets = [...after]
      .filter((id) => !before.has(id))
      .sort()
      .map((id) => ({ nodeId: id, name: names.get(id) ?? id }));
    const removedTargets = [...before]
      .filter((id) => !after.has(id))
      .sort()
      .map((id) => ({ nodeId: id, name: names.get(id) ?? id }));
    if (addedTargets.length === 0 && removedTargets.length === 0) continue;
    changes.push({
      nodeId,
      name: headNode.name,
      ...(headNode.path ? { path: headNode.path } : {}),
      addedTargets,
      removedTargets,
    });
  }
  return changes.sort((a, b) => a.nodeId.localeCompare(b.nodeId));
}

function dependencyTargets(
  graph: KnowledgeGraph,
): ReadonlyMap<string, ReadonlySet<string>> {
  const targets = new Map<string, Set<string>>();
  for (const edge of graph.edges) {
    if (edge.confidence === "unresolved" || !DEPENDENCY_KINDS.has(edge.kind))
      continue;
    const set = targets.get(edge.source) ?? new Set<string>();
    set.add(edge.target);
    targets.set(edge.source, set);
  }
  return targets;
}

function buildProjection(
  base: KnowledgeGraph,
  head: KnowledgeGraph,
  addedFiles: readonly SymbolChange[],
  removedFiles: readonly SymbolChange[],
  addedSymbols: readonly SymbolChange[],
  removedSymbols: readonly SymbolChange[],
  changedDependencies: readonly DependencyChange[],
  addedRelationships: readonly RelationshipChange[],
  removedRelationships: readonly RelationshipChange[],
  introducedCycles: readonly DependencyCycle[],
): { projection: ArchitectureComparison["projection"]; truncated: boolean } {
  const baseNodes = new Map(base.nodes.map((node) => [node.id, node]));
  const headNodes = new Map(head.nodes.map((node) => [node.id, node]));
  const marks = new Map<string, "added" | "removed" | "changed">();
  for (const change of [...addedFiles, ...addedSymbols])
    marks.set(change.id, "added");
  for (const change of [...removedFiles, ...removedSymbols])
    marks.set(change.id, "removed");
  for (const change of changedDependencies) {
    if (!marks.has(change.nodeId)) marks.set(change.nodeId, "changed");
    for (const target of change.addedTargets)
      if (!marks.has(target.nodeId)) marks.set(target.nodeId, "added");
    for (const target of change.removedTargets)
      if (!marks.has(target.nodeId)) marks.set(target.nodeId, "removed");
  }
  for (const cycle of introducedCycles)
    for (const nodeId of cycle.nodeIds)
      if (!marks.has(nodeId)) marks.set(nodeId, "changed");

  const ordered = [...marks.entries()].sort(([a], [b]) => a.localeCompare(b));
  const truncated = ordered.length > 180;
  const visible = new Map(ordered.slice(0, 180));
  const nodes = [...visible.entries()].flatMap(([id, mark]) => {
    const node = headNodes.get(id) ?? baseNodes.get(id);
    if (!node) return [];
    return [
      {
        ...node,
        metadata: { ...(node.metadata ?? {}), change: mark },
      },
    ];
  });
  const visibleIds = new Set(nodes.map((node) => node.id));
  const edges = [
    ...markEdges(head, addedRelationships, "added", visibleIds),
    ...markEdges(base, removedRelationships, "removed", visibleIds),
  ].sort((a, b) => a.id.localeCompare(b.id));
  return { projection: { nodes, edges }, truncated };
}

function markEdges(
  graph: KnowledgeGraph,
  changes: readonly RelationshipChange[],
  change: "added" | "removed",
  visible: ReadonlySet<string>,
): GraphEdge[] {
  const ids = new Set(changes.map((item) => item.id));
  return graph.edges
    .filter(
      (edge) =>
        ids.has(edge.id) &&
        visible.has(edge.source) &&
        visible.has(edge.target),
    )
    .map((edge) => ({
      ...edge,
      metadata: { ...(edge.metadata ?? {}), change },
    }));
}

function sortChanges(changes: readonly SymbolChange[]): SymbolChange[] {
  return [...changes].sort((a, b) => a.id.localeCompare(b.id));
}
