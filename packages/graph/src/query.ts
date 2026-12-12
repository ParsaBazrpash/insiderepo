import type {
  GraphEdge,
  GraphEdgeKind,
  GraphNode,
  KnowledgeGraph,
} from "@insiderepo/shared";

const DEPENDENCY_KINDS = new Set<GraphEdgeKind>([
  "imports",
  "dynamic-imports",
  "re-exports",
  "depends-on",
]);

export type DependencyCycle = { nodeIds: string[]; edgeIds: string[] };

// Graphs are treated as immutable once built, so derived indexes are cached
// by the identity of their node and edge arrays.
const indexCache = new WeakMap<
  readonly GraphEdge[],
  WeakMap<readonly GraphNode[], GraphIndex>
>();
const cycleCache = new WeakMap<readonly GraphEdge[], DependencyCycle[]>();

export class GraphIndex {
  readonly nodesById: ReadonlyMap<string, GraphNode>;
  readonly outgoing: ReadonlyMap<string, readonly GraphEdge[]>;
  readonly incoming: ReadonlyMap<string, readonly GraphEdge[]>;

  constructor(readonly graph: Pick<KnowledgeGraph, "nodes" | "edges">) {
    this.nodesById = new Map(graph.nodes.map((node) => [node.id, node]));
    this.outgoing = buildEdgeIndex(graph.edges, "source");
    this.incoming = buildEdgeIndex(graph.edges, "target");
  }

  /** Returns a shared index for an immutable graph. */
  static for(graph: Pick<KnowledgeGraph, "nodes" | "edges">): GraphIndex {
    let byNodes = indexCache.get(graph.edges);
    if (!byNodes) {
      byNodes = new WeakMap();
      indexCache.set(graph.edges, byNodes);
    }
    let index = byNodes.get(graph.nodes);
    if (!index) {
      index = new GraphIndex(graph);
      byNodes.set(graph.nodes, index);
    }
    return index;
  }

  directDependencies(nodeId: string): readonly GraphNode[] {
    return uniqueNodes(
      (this.outgoing.get(nodeId) ?? [])
        .filter(isDependencyEdge)
        .map((edge) => this.nodesById.get(edge.target)),
    );
  }

  reverseDependencies(nodeId: string): readonly GraphNode[] {
    return uniqueNodes(
      (this.incoming.get(nodeId) ?? [])
        .filter(isDependencyEdge)
        .map((edge) => this.nodesById.get(edge.source)),
    );
  }

  transitiveDependencies(
    nodeId: string,
    maxDepth = Number.POSITIVE_INFINITY,
  ): readonly GraphNode[] {
    return this.traverse(nodeId, "outgoing", maxDepth);
  }

  transitiveDependents(
    nodeId: string,
    maxDepth = Number.POSITIVE_INFINITY,
  ): readonly GraphNode[] {
    return this.traverse(nodeId, "incoming", maxDepth);
  }

  private traverse(
    start: string,
    direction: "outgoing" | "incoming",
    maxDepth: number,
  ): readonly GraphNode[] {
    const visited = new Set([start]);
    const results: GraphNode[] = [];
    const queue = [{ id: start, depth: 0 }];
    for (let cursor = 0; cursor < queue.length; cursor += 1) {
      const current = queue[cursor];
      if (!current || current.depth >= maxDepth) continue;
      const adjacent =
        direction === "outgoing"
          ? this.outgoing.get(current.id)
          : this.incoming.get(current.id);
      const ids = (adjacent ?? [])
        .filter(isDependencyEdge)
        .map((edge) => (direction === "outgoing" ? edge.target : edge.source))
        .sort();
      for (const id of ids) {
        if (visited.has(id)) continue;
        visited.add(id);
        const node = this.nodesById.get(id);
        if (node) results.push(node);
        queue.push({ id, depth: current.depth + 1 });
      }
    }
    return results;
  }
}

export function findDependencyCycles(
  edges: readonly GraphEdge[],
): DependencyCycle[] {
  const cached = cycleCache.get(edges);
  if (cached) return cloneCycles(cached);
  const cycles = computeDependencyCycles(edges);
  cycleCache.set(edges, cycles);
  return cloneCycles(cycles);
}

function cloneCycles(cycles: readonly DependencyCycle[]): DependencyCycle[] {
  return cycles.map((cycle) => ({
    nodeIds: [...cycle.nodeIds],
    edgeIds: [...cycle.edgeIds],
  }));
}

function computeDependencyCycles(
  edges: readonly GraphEdge[],
): DependencyCycle[] {
  const dependencies = edges.filter(isDependencyEdge);
  const adjacency = new Map<string, string[]>();
  for (const edge of dependencies) {
    const targets = adjacency.get(edge.source) ?? [];
    targets.push(edge.target);
    adjacency.set(edge.source, targets);
  }
  for (const targets of adjacency.values()) targets.sort();
  const nodeIds = new Set(
    dependencies.flatMap((edge) => [edge.source, edge.target]),
  );
  const reverse = new Map<string, string[]>();
  for (const edge of dependencies) {
    const sources = reverse.get(edge.target) ?? [];
    sources.push(edge.source);
    reverse.set(edge.target, sources);
  }
  for (const sources of reverse.values()) sources.sort();
  const order: string[] = [];
  const visited = new Set<string>();
  for (const nodeId of [...nodeIds].sort()) {
    if (visited.has(nodeId)) continue;
    const stack = [{ nodeId, expanded: false }];
    while (stack.length > 0) {
      const current = stack.pop();
      if (!current) continue;
      if (current.expanded) {
        order.push(current.nodeId);
        continue;
      }
      if (visited.has(current.nodeId)) continue;
      visited.add(current.nodeId);
      stack.push({ nodeId: current.nodeId, expanded: true });
      for (const target of [...(adjacency.get(current.nodeId) ?? [])].reverse())
        if (!visited.has(target))
          stack.push({ nodeId: target, expanded: false });
    }
  }
  const assigned = new Set<string>();
  const components: string[][] = [];
  for (const nodeId of order.reverse()) {
    if (assigned.has(nodeId)) continue;
    const component: string[] = [];
    const stack = [nodeId];
    assigned.add(nodeId);
    while (stack.length > 0) {
      const current = stack.pop();
      if (!current) continue;
      component.push(current);
      for (const source of reverse.get(current) ?? []) {
        if (assigned.has(source)) continue;
        assigned.add(source);
        stack.push(source);
      }
    }
    components.push(component);
  }
  const selfLoops = new Set(
    dependencies
      .filter((edge) => edge.source === edge.target)
      .map((edge) => edge.source),
  );
  const cyclic = components.filter(
    (component) =>
      component.length > 1 ||
      (component[0] !== undefined && selfLoops.has(component[0])),
  );
  const componentOf = new Map<string, number>();
  cyclic.forEach((component, index) => {
    for (const nodeId of component) componentOf.set(nodeId, index);
  });
  const edgeIds = cyclic.map((): string[] => []);
  for (const edge of dependencies) {
    const component = componentOf.get(edge.source);
    if (component !== undefined && componentOf.get(edge.target) === component)
      edgeIds[component]?.push(edge.id);
  }
  return cyclic
    .map((component, index) => ({
      nodeIds: component.sort(),
      edgeIds: (edgeIds[index] ?? []).sort(),
    }))
    .sort((a, b) => a.nodeIds.join("\0").localeCompare(b.nodeIds.join("\0")));
}

export function groupModules(
  nodes: readonly GraphNode[],
): ReadonlyMap<string, readonly GraphNode[]> {
  const groups = new Map<string, GraphNode[]>();
  for (const node of nodes.filter(
    (candidate) => candidate.kind === "module" && candidate.path,
  )) {
    const segments = node.path?.split("/") ?? [];
    const group =
      ["apps", "packages"].includes(segments[0] ?? "") && segments[1]
        ? `${segments[0]}/${segments[1]}`
        : posixDirname(node.path ?? ".");
    const values = groups.get(group) ?? [];
    values.push(node);
    groups.set(group, values);
  }
  for (const values of groups.values())
    values.sort((a, b) => a.id.localeCompare(b.id));
  return new Map([...groups.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

export function serializeGraph(graph: KnowledgeGraph, space = 2): string {
  return JSON.stringify(
    {
      ...graph,
      nodes: [...graph.nodes].sort((a, b) => a.id.localeCompare(b.id)),
      edges: [...graph.edges].sort((a, b) => a.id.localeCompare(b.id)),
      diagnostics: [...graph.diagnostics].sort((a, b) =>
        `${a.path ?? ""}:${a.code}`.localeCompare(`${b.path ?? ""}:${b.code}`),
      ),
    },
    null,
    space,
  );
}

function isDependencyEdge(edge: GraphEdge): boolean {
  return DEPENDENCY_KINDS.has(edge.kind) && edge.confidence !== "unresolved";
}

function buildEdgeIndex(
  edges: readonly GraphEdge[],
  key: "source" | "target",
): ReadonlyMap<string, readonly GraphEdge[]> {
  const index = new Map<string, GraphEdge[]>();
  for (const edge of edges) {
    const values = index.get(edge[key]) ?? [];
    values.push(edge);
    index.set(edge[key], values);
  }
  for (const values of index.values())
    values.sort((a, b) => a.id.localeCompare(b.id));
  return index;
}

function uniqueNodes(
  nodes: readonly (GraphNode | undefined)[],
): readonly GraphNode[] {
  const unique = new Map(
    nodes
      .filter((node): node is GraphNode => Boolean(node))
      .map((node) => [node.id, node]),
  );
  return [...unique.values()].sort((a, b) => a.id.localeCompare(b.id));
}

function posixDirname(value: string): string {
  const normalized = value.replace(/\/+$/, "");
  const separator = normalized.lastIndexOf("/");
  return separator < 0 ? "." : normalized.slice(0, separator) || ".";
}
