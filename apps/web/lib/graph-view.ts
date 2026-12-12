import {
  CALL_PATH_LIMITATION,
  IMPACT_LIMITATION,
  exploreStaticCallPaths,
  findDependencyCycles,
  inspectChangeImpact,
  listCallStartNodes,
  onboardingDiagram,
  type DiagramMark,
} from "@insiderepo/graph";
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
  | "impact"
  | "paths"
  | "guide"
  | "compare";

export type NodeMark = DiagramMark;

export type GraphFilters = {
  confidence: ReadonlySet<Confidence>;
  showExternal: boolean;
  showUnresolved: boolean;
  languages: ReadonlySet<"javascript" | "typescript">;
  detailLevel: 1 | 2 | 3;
  impactDepth: number;
  callDepth: number;
};

export type GraphProjection = {
  nodes: readonly GraphNode[];
  edges: readonly GraphEdge[];
  truncated: boolean;
  totalCandidates: number;
  cycleNodeIds: ReadonlySet<string>;
  nodeMarks: ReadonlyMap<string, NodeMark>;
  notice?: string;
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
  {
    id: "paths",
    label: "Call paths",
    description: "Statically discoverable calls, not runtime traces",
  },
  {
    id: "guide",
    label: "Onboarding",
    description: "Evidence-backed repository reading guide",
  },
  {
    id: "compare",
    label: "Compare",
    description: "Architecture differences between Git revisions",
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
  if (
    graph.edges.some((edge) => edge.kind === "calls") ||
    graph.diagnostics.some(
      (diagnostic) =>
        diagnostic.code === "call-unsupported" ||
        diagnostic.code === "call-unresolved",
    )
  )
    modes.add("paths");
  modes.add("guide");
  modes.add("compare");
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
    focusedPathId?: string;
  } = {},
): GraphProjection {
  const cycles = findDependencyCycles(graph.edges);
  const cycleNodeIds = new Set(cycles.flatMap((cycle) => cycle.nodeIds));
  const nodeMarks = new Map<string, NodeMark>();
  let notice: string | undefined;
  let candidates: GraphNode[];
  let candidateEdges: GraphEdge[];

  if (mode === "architecture") {
    const expandedPaths = new Set<string>();
    for (const id of options.expandedGroups ?? []) {
      if (!id.startsWith("directory:")) continue;
      expandedPaths.add(id.slice("directory:".length));
    }
    // A directory or module is shown when its parent directory is expanded.
    const parentExpanded = (nodePath: string | undefined) => {
      if (!nodePath) return false;
      const separator = nodePath.lastIndexOf("/");
      return separator > 0 && expandedPaths.has(nodePath.slice(0, separator));
    };
    candidates = graph.nodes.filter((node) => {
      if (node.kind === "repository") return true;
      if (node.kind === "directory") {
        const depth = (node.path?.match(/\//g) ?? []).length;
        return depth <= 1 || parentExpanded(node.path);
      }
      return (
        node.kind === "module" &&
        (!node.path?.includes("/") || parentExpanded(node.path))
      );
    });
    const ids = new Set(candidates.map((node) => node.id));
    // Modules are declared by files, which this view hides, so each visible
    // module borrows its file's `contains` edge to stay attached to its
    // directory.
    candidateEdges = graph.edges.flatMap((edge) => {
      if (edge.kind !== "contains" || !ids.has(edge.source)) return [];
      if (ids.has(edge.target)) return [edge];
      if (!edge.target.startsWith("file:")) return [];
      const moduleId = `module:${edge.target.slice("file:".length)}`;
      return ids.has(moduleId) ? [{ ...edge, target: moduleId }] : [];
    });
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
    candidates = graph.nodes.filter(
      (node) =>
        kinds.has(node.kind) ||
        ((node.kind === "interface" || node.kind === "type") &&
          node.id === options.selectedNodeId),
    );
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
  } else if (mode === "paths") {
    const selected = options.selectedNodeId;
    notice = CALL_PATH_LIMITATION;
    if (!selected) {
      candidates = [...listCallStartNodes(graph)];
      candidateEdges = [];
    } else {
      const exploration = exploreStaticCallPaths(graph, selected, {
        maxDepth: filters.callDepth,
        maxPaths: 25,
      });
      const focused = exploration.paths.find(
        (path) => path.id === options.focusedPathId,
      );
      const pathNodes = focused
        ? focused.nodeIds
        : exploration.paths.flatMap((path) => path.nodeIds);
      const ids = new Set<string>([selected, ...pathNodes]);
      for (const step of exploration.unresolved) if (step.to) ids.add(step.to);
      for (const id of ids) if (id !== selected) nodeMarks.set(id, "path");
      candidates = graph.nodes.filter((node) => ids.has(node.id));
      candidateEdges = graph.edges.filter(
        (edge) =>
          edge.kind === "calls" && ids.has(edge.source) && ids.has(edge.target),
      );
      if (exploration.truncated)
        notice = `${notice} Traversal stopped at the configured depth or path limit.`;
      if (exploration.unsupported.length > 0)
        notice = `${notice} ${exploration.unsupported.length} unsupported call${exploration.unsupported.length === 1 ? "" : "s"} were not expanded.`;
    }
  } else if (mode === "guide") {
    const diagram = onboardingDiagram(graph);
    candidates = [...diagram.nodes];
    candidateEdges = [...diagram.edges];
    notice =
      "Onboarding map of discovered entry points, modules, routes, and tests.";
  } else if (mode === "compare") {
    candidates = [];
    candidateEdges = [];
    notice =
      "Compare two Git revisions of this local repository. Static differences only.";
  } else {
    const selected = options.selectedNodeId;
    notice = IMPACT_LIMITATION;
    if (!selected)
      return {
        nodes: [],
        edges: [],
        truncated: false,
        totalCandidates: 0,
        cycleNodeIds,
        nodeMarks,
        notice,
      };
    const impact = inspectChangeImpact(graph, selected, {
      maxDepth: filters.impactDepth,
      maxResults: 300,
    });
    const impacted = [...impact.direct, ...impact.transitive];
    for (const item of impacted) nodeMarks.set(item.nodeId, "impact");
    for (const test of impact.relatedTests)
      nodeMarks.set(test.nodeId, "related-test");
    const ids = new Set<string>([
      selected,
      ...impacted.map((item) => item.nodeId),
      ...impact.relatedTests.map((test) => test.nodeId),
    ]);
    candidates = graph.nodes.filter((node) => ids.has(node.id));
    candidateEdges = graph.edges.filter(
      (edge) => ids.has(edge.source) && ids.has(edge.target),
    );
    if (impact.truncated)
      notice = `${notice} Results stopped at the configured depth or result limit.`;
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
  for (const id of [...nodeMarks.keys()])
    if (!visibleIds.has(id)) nodeMarks.delete(id);
  return {
    nodes: candidates,
    edges: candidateEdges,
    truncated: totalCandidates > candidates.length,
    totalCandidates,
    cycleNodeIds,
    nodeMarks,
    ...(notice ? { notice } : {}),
  };
}

export function modeForNode(node: GraphNode): GraphMode {
  switch (node.kind) {
    case "file":
      return "files";
    case "module":
    case "external-package":
    case "unresolved-reference":
      return "modules";
    case "function":
    case "method":
    case "class":
    case "interface":
    case "type":
      return "functions";
    case "api-endpoint":
      return "api";
    default:
      return "architecture";
  }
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
