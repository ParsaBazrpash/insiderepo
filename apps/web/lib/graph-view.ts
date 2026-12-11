import { analyzeChangeImpact, findDependencyCycles } from "@insiderepo/graph";
import type {
  Confidence,
  GraphEdge,
  GraphNode,
  GraphNodeKind,
  KnowledgeGraph,
} from "@insiderepo/shared";

export type GraphMode =
  | "architecture"
  | "files"
  | "modules"
  | "functions"
  | "api"
  | "cycles"
  | "impact";

export type GraphFilters = {
  confidence: ReadonlySet<Confidence>;
  showExternal: boolean;
  showUnresolved: boolean;
  languages: ReadonlySet<"javascript" | "typescript">;
  detailLevel: 1 | 2 | 3;
};

export type GraphProjection = {
  nodes: readonly GraphNode[];
  edges: readonly GraphEdge[];
  truncated: boolean;
  totalCandidates: number;
  cycleNodeIds: ReadonlySet<string>;
};

export const GRAPH_MODES: ReadonlyArray<{
  id: GraphMode;
  label: string;
  description: string;
}> = [
  {
    id: "architecture",
    label: "Architecture",
    description: "Repository and directory hierarchy",
  },
  { id: "files", label: "Files", description: "File dependency graph" },
  {
    id: "modules",
    label: "Modules",
    description: "Module imports and re-exports",
  },
  {
    id: "functions",
    label: "Functions",
    description: "Supported static call relationships",
  },
  {
    id: "api",
    label: "API routes",
    description: "Detected handlers and endpoints",
  },
  {
    id: "cycles",
    label: "Cycles",
    description: "Circular module dependencies",
  },
  {
    id: "impact",
    label: "Change impact",
    description: "Potential reverse impact from selection",
  },
];

const DEPENDENCY_KINDS = new Set<GraphEdge["kind"]>([
  "imports",
  "dynamic-imports",
  "re-exports",
  "depends-on",
]);

export function availableModes(
  graph: KnowledgeGraph,
  selectedNodeId?: string,
): ReadonlySet<GraphMode> {
  const modes = new Set<GraphMode>(["architecture", "files", "modules"]);
  if (
    graph.edges.some((edge) => edge.kind === "calls" || edge.kind === "extends")
  )
    modes.add("functions");
  if (graph.nodes.some((node) => node.kind === "api-endpoint"))
    modes.add("api");
  if (findDependencyCycles(graph.edges).length > 0) modes.add("cycles");
  if (selectedNodeId) modes.add("impact");
  return modes;
}

export function projectGraph(
  graph: KnowledgeGraph,
  mode: GraphMode,
  filters: GraphFilters,
  options: {
    selectedNodeId?: string;
    expandedGroups?: ReadonlySet<string>;
    query?: string;
  } = {},
): GraphProjection {
  const cycles = findDependencyCycles(graph.edges);
  const cycleNodeIds = new Set(cycles.flatMap((cycle) => cycle.nodeIds));
  let candidates: GraphNode[];
  let candidateEdges: GraphEdge[];

  if (mode === "architecture") {
    const expanded = options.expandedGroups ?? new Set<string>();
    candidates = graph.nodes.filter((node) => {
      if (node.kind === "repository") return true;
      if (node.kind === "directory") {
        const depth = (node.path?.match(/\//g) ?? []).length;
        return depth <= 1 || [...expanded].some((id) => node.id.startsWith(id));
      }
      return (
        node.kind === "module" &&
        [...expanded].some((id) => {
          const directory = graph.nodes.find(
            (candidate) => candidate.id === id,
          );
          return Boolean(
            directory?.path && node.path?.startsWith(`${directory.path}/`),
          );
        })
      );
    });
    const ids = new Set(candidates.map((node) => node.id));
    candidateEdges = graph.edges.filter(
      (edge) =>
        (edge.kind === "contains" || edge.kind === "declares") &&
        ids.has(edge.source) &&
        ids.has(edge.target),
    );
  } else if (mode === "files" || mode === "modules") {
    candidates = graph.nodes.filter((node) =>
      mode === "files"
        ? node.kind === "file"
        : node.kind === "module" ||
          node.kind === "external-package" ||
          node.kind === "unresolved-reference",
    );
    const ids = new Set(candidates.map((node) => node.id));
    candidateEdges = graph.edges
      .filter((edge) => DEPENDENCY_KINDS.has(edge.kind))
      .map((edge) =>
        mode === "files"
          ? {
              ...edge,
              source: edge.source.replace(/^module:/, "file:"),
              target: edge.target.replace(/^module:/, "file:"),
            }
          : edge,
      )
      .filter((edge) => ids.has(edge.source) && ids.has(edge.target));
  } else if (mode === "functions") {
    const kinds = new Set<GraphNodeKind>(["function", "method", "class"]);
    candidates = graph.nodes.filter((node) => kinds.has(node.kind));
    const ids = new Set(candidates.map((node) => node.id));
    candidateEdges = graph.edges.filter(
      (edge) =>
        (edge.kind === "calls" || edge.kind === "extends") &&
        ids.has(edge.source) &&
        ids.has(edge.target),
    );
  } else if (mode === "api") {
    const routeEdges = graph.edges.filter(
      (edge) => edge.kind === "handles-route",
    );
    const ids = new Set(
      routeEdges.flatMap((edge) => [edge.source, edge.target]),
    );
    candidates = graph.nodes.filter((node) => ids.has(node.id));
    candidateEdges = routeEdges;
  } else if (mode === "cycles") {
    candidates = graph.nodes.filter((node) => cycleNodeIds.has(node.id));
    const cycleEdgeIds = new Set(cycles.flatMap((cycle) => cycle.edgeIds));
    candidateEdges = graph.edges.filter((edge) => cycleEdgeIds.has(edge.id));
  } else {
    const selected = options.selectedNodeId;
    if (!selected)
      return {
        nodes: [],
        edges: [],
        truncated: false,
        totalCandidates: 0,
        cycleNodeIds,
      };
    const impact = analyzeChangeImpact(graph, selected, {
      maxDepth: 6,
      maxResults: 300,
    });
    const ids = new Set([
      selected,
      ...impact.impacted.map((item) => item.nodeId),
    ]);
    candidates = graph.nodes.filter((node) => ids.has(node.id));
    candidateEdges = graph.edges.filter(
      (edge) => ids.has(edge.source) && ids.has(edge.target),
    );
  }

  candidates = candidates.filter((node) => {
    if (!filters.showExternal && node.kind === "external-package") return false;
    if (!filters.showUnresolved && node.kind === "unresolved-reference")
      return false;
    return !node.language || filters.languages.has(node.language);
  });
  const allowedNodes = new Set(candidates.map((node) => node.id));
  candidateEdges = candidateEdges.filter(
    (edge) =>
      allowedNodes.has(edge.source) &&
      allowedNodes.has(edge.target) &&
      filters.confidence.has(edge.confidence),
  );

  const query = options.query?.trim().toLowerCase();
  if (query) {
    const matching = new Set(
      candidates
        .filter((node) =>
          `${node.name} ${node.path ?? ""} ${node.kind}`
            .toLowerCase()
            .includes(query),
        )
        .map((node) => node.id),
    );
    for (const edge of candidateEdges) {
      if (matching.has(edge.source)) matching.add(edge.target);
      if (matching.has(edge.target)) matching.add(edge.source);
    }
    candidates = candidates.filter((node) => matching.has(node.id));
    const matchingIds = new Set(candidates.map((node) => node.id));
    candidateEdges = candidateEdges.filter(
      (edge) => matchingIds.has(edge.source) && matchingIds.has(edge.target),
    );
  }

  const totalCandidates = candidates.length;
  const limit =
    filters.detailLevel === 1 ? 70 : filters.detailLevel === 2 ? 140 : 260;
  const selected = options.selectedNodeId;
  const degrees = new Map<string, number>();
  for (const edge of candidateEdges) {
    degrees.set(edge.source, (degrees.get(edge.source) ?? 0) + 1);
    degrees.set(edge.target, (degrees.get(edge.target) ?? 0) + 1);
  }
  candidates.sort((a, b) => {
    if (a.id === selected) return -1;
    if (b.id === selected) return 1;
    const degreeA = degrees.get(a.id) ?? 0;
    const degreeB = degrees.get(b.id) ?? 0;
    return degreeB - degreeA || a.id.localeCompare(b.id);
  });
  candidates = candidates.slice(0, limit);
  const visibleIds = new Set(candidates.map((node) => node.id));
  candidateEdges = candidateEdges.filter(
    (edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target),
  );
  return {
    nodes: candidates,
    edges: candidateEdges,
    truncated: totalCandidates > candidates.length,
    totalCandidates,
    cycleNodeIds,
  };
}

export function buildFileTree(graph: KnowledgeGraph): FileTreeNode[] {
  const root: MutableFileTreeNode = {
    name: graph.repository.name,
    path: "",
    kind: "directory",
    children: new Map(),
  };
  for (const file of graph.nodes.filter(
    (node) => node.kind === "file" && node.path,
  )) {
    const parts = file.path?.split("/") ?? [];
    let current = root;
    parts.forEach((part, index) => {
      const isFile = index === parts.length - 1;
      let child = current.children.get(part);
      if (!child) {
        child = {
          name: part,
          path: parts.slice(0, index + 1).join("/"),
          kind: isFile ? "file" : "directory",
          ...(isFile ? { nodeId: file.id, language: file.language } : {}),
          children: new Map(),
        };
        current.children.set(part, child);
      }
      current = child;
    });
  }
  return [...root.children.values()].map(freezeTree).sort(treeSort);
}

export type FileTreeNode = {
  name: string;
  path: string;
  kind: "directory" | "file";
  nodeId?: string;
  language?: "javascript" | "typescript";
  children: readonly FileTreeNode[];
};

type MutableFileTreeNode = Omit<FileTreeNode, "children"> & {
  children: Map<string, MutableFileTreeNode>;
};

function freezeTree(node: MutableFileTreeNode): FileTreeNode {
  return {
    ...node,
    children: [...node.children.values()].map(freezeTree).sort(treeSort),
  };
}

function treeSort(a: FileTreeNode, b: FileTreeNode) {
  if (a.kind !== b.kind) return a.kind === "directory" ? -1 : 1;
  return a.name.localeCompare(b.name);
}
