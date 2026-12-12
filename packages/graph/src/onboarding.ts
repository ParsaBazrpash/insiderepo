import type {
  Confidence,
  GraphEdge,
  GraphNode,
  KnowledgeGraph,
  SourceReference,
} from "@insiderepo/shared";
import { isTestPath } from "./impact";
import { GraphIndex } from "./query";

export const ONBOARDING_LIMITATION =
  "This guide is assembled from static analysis evidence without an AI service. It describes discovered structure, not runtime behavior. Empty sections mean no supporting evidence was found.";

export type OnboardingItem = {
  label: string;
  detail: string;
  nodeId?: string;
  path?: string;
  confidence?: Confidence;
  evidence?: readonly SourceReference[];
};

export type OnboardingSection = {
  id: string;
  title: string;
  summary: string;
  items: readonly OnboardingItem[];
  limitation?: string;
};

export type ReadingStep = {
  label: string;
  reason: string;
  nodeId?: string;
  path?: string;
};

export type OnboardingGuide = {
  title: string;
  overview: string;
  sections: readonly OnboardingSection[];
  readingOrder: readonly ReadingStep[];
  disclaimer: typeof ONBOARDING_LIMITATION;
};

const DATA_PACKAGES = new Set([
  "prisma",
  "@prisma/client",
  "drizzle-orm",
  "knex",
  "mongoose",
  "typeorm",
  "pg",
  "postgres",
  "mysql",
  "mysql2",
  "better-sqlite3",
  "sqlite3",
  "sequelize",
  "kysely",
  "ioredis",
  "redis",
  "mongodb",
]);

const CONFIG_PATTERNS: readonly { label: string; pattern: RegExp }[] = [
  { label: "Package manifest", pattern: /(^|\/)package\.json$/ },
  { label: "pnpm workspace", pattern: /(^|\/)pnpm-workspace\.yaml$/ },
  { label: "TypeScript config", pattern: /(^|\/)tsconfig(?:\.[^/]+)?\.json$/ },
  { label: "Next.js config", pattern: /(^|\/)next\.config\.[cm]?[jt]s$/ },
  { label: "Vite config", pattern: /(^|\/)vite\.config\.[cm]?[jt]s$/ },
  { label: "ESLint config", pattern: /(^|\/)eslint\.config\.[cm]?[jt]s$/ },
  { label: "Vitest config", pattern: /(^|\/)vitest\.config\.[cm]?[jt]s$/ },
  {
    label: "Playwright config",
    pattern: /(^|\/)playwright\.config\.[cm]?[jt]s$/,
  },
];

export function buildOnboardingGuide(graph: KnowledgeGraph): OnboardingGuide {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const sections = [
    overviewSection(graph),
    entrySection(graph, nodes),
    moduleSection(graph),
    configSection(graph),
    apiSection(graph, nodes),
    dataSection(graph, nodes),
    testSection(graph),
  ];
  return {
    title: `${graph.repository.name} exploration guide`,
    overview: sections[0]?.summary ?? graph.repository.name,
    sections,
    readingOrder: readingOrder(graph, nodes),
    disclaimer: ONBOARDING_LIMITATION,
  };
}

export function onboardingDiagram(graph: KnowledgeGraph): {
  nodes: readonly GraphNode[];
  edges: readonly GraphEdge[];
} {
  const guide = buildOnboardingGuide(graph);
  const ids = new Set<string>();
  for (const section of guide.sections)
    for (const item of section.items) if (item.nodeId) ids.add(item.nodeId);
  for (const step of guide.readingOrder) if (step.nodeId) ids.add(step.nodeId);
  const index = GraphIndex.for(graph);
  const selected = [...ids]
    .flatMap((id) => {
      const node = index.nodesById.get(id);
      return node ? [node] : [];
    })
    .slice(0, 40);
  const visible = new Set(selected.map((node) => node.id));
  const edges = graph.edges.filter(
    (edge) =>
      visible.has(edge.source) &&
      visible.has(edge.target) &&
      (edge.kind === "imports" ||
        edge.kind === "re-exports" ||
        edge.kind === "contains" ||
        edge.kind === "declares" ||
        edge.kind === "entry-point" ||
        edge.kind === "handles-route"),
  );
  return { nodes: selected, edges };
}

function overviewSection(graph: KnowledgeGraph): OnboardingSection {
  const languages = unique(
    graph.nodes.flatMap((node) => (node.language ? [node.language] : [])),
  );
  const frameworks = graph.repository.frameworks.map(
    (framework) =>
      `${framework.name} (${framework.confidence}; ${framework.evidence.join(", ") || "no evidence path"})`,
  );
  const stats = graph.statistics;
  return {
    id: "overview",
    title: "Project overview",
    summary: [
      `${graph.repository.name} is ${graph.repository.isMonorepo ? "a monorepo" : "a single-package repository"}.`,
      graph.repository.packageManager
        ? `Package manager signal: ${graph.repository.packageManager}.`
        : "No package manager manifest was detected.",
      languages.length
        ? `Indexed languages: ${languages.join(", ")}.`
        : "No JavaScript or TypeScript files were indexed.",
      `Analyzed ${stats.analyzedFiles} source files, ${stats.functions} functions, ${stats.classes} classes, and ${stats.moduleDependencies} module dependencies.`,
      frameworks.length
        ? `Framework signals: ${frameworks.join("; ")}.`
        : "No supported framework signal was detected.",
    ].join(" "),
    items: graph.repository.workspaces.map((workspace) => ({
      label: workspace.name,
      detail: `${workspace.path}${workspace.private ? " · private workspace" : ""}`,
      path: workspace.path,
      confidence: "verified" as const,
    })),
  };
}

function entrySection(
  graph: KnowledgeGraph,
  nodes: ReadonlyMap<string, GraphNode>,
): OnboardingSection {
  const index = GraphIndex.for(graph);
  const items = graph.repository.entryPoints.map((entry) => {
    const moduleNode = nodes.get(`module:${entry}`);
    const edge = moduleNode
      ? index.incoming
          .get(moduleNode.id)
          ?.find((candidate) => candidate.kind === "entry-point")
      : undefined;
    return {
      label: entry,
      detail: edge
        ? "Detected from a package manifest field or a conventional filename."
        : "Listed as an entry point, without a resolved module node.",
      ...(moduleNode
        ? { nodeId: moduleNode.id, path: entry }
        : { path: entry }),
      confidence: "verified" as const,
      evidence: edge?.evidence ?? [],
    };
  });
  return {
    id: "entry-points",
    title: "Main entry points",
    summary: items.length
      ? `${items.length} supported entry point${items.length === 1 ? "" : "s"} were detected.`
      : "No supported entry point was detected.",
    items,
    ...(items.length
      ? {}
      : {
          limitation:
            "Entry detection covers package main/module/bin fields and conventional index, server, and src/index filenames.",
        }),
  };
}

function moduleSection(graph: KnowledgeGraph): OnboardingSection {
  const index = GraphIndex.for(graph);
  const modules = graph.nodes
    .filter(
      (node) => node.kind === "module" && node.path && !isTestPath(node.path),
    )
    .map((node) => ({
      node,
      degree:
        (index.incoming.get(node.id)?.length ?? 0) +
        (index.outgoing.get(node.id)?.length ?? 0),
    }))
    .sort((a, b) => b.degree - a.degree || a.node.id.localeCompare(b.node.id))
    .slice(0, 8);
  return {
    id: "modules",
    title: "Major modules",
    summary: modules.length
      ? "Ranked by the number of indexed relationships. Rank is a static connectivity signal, not an importance claim."
      : "No source modules were indexed.",
    items: modules.map(({ node, degree }) => ({
      label: node.name,
      detail: `${node.path ?? node.id} · ${degree} indexed relationships`,
      nodeId: node.id,
      ...(node.path ? { path: node.path } : {}),
      ...(node.source ? { evidence: [node.source] } : {}),
      confidence: "verified" as const,
    })),
  };
}

function configSection(graph: KnowledgeGraph): OnboardingSection {
  const items: OnboardingItem[] = [];
  for (const file of graph.nodes.filter((node) => node.kind === "file")) {
    if (!file.path) continue;
    const match = CONFIG_PATTERNS.find((pattern) =>
      pattern.pattern.test(file.path ?? ""),
    );
    if (!match) continue;
    items.push({
      label: file.path,
      detail: match.label,
      nodeId: file.id,
      path: file.path,
      confidence: "verified",
    });
  }
  items.sort((a, b) => a.label.localeCompare(b.label));
  return {
    id: "configuration",
    title: "Important configuration files",
    summary: items.length
      ? "These configuration files are present in the indexed file inventory."
      : "No supported configuration files were indexed.",
    items,
    limitation:
      "Hidden files such as .gitignore are excluded unless hidden-file scanning is enabled. Environment and credential files are never indexed.",
  };
}

function apiSection(
  graph: KnowledgeGraph,
  nodes: ReadonlyMap<string, GraphNode>,
): OnboardingSection {
  const index = GraphIndex.for(graph);
  const items = graph.nodes
    .filter((node) => node.kind === "api-endpoint")
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((endpoint) => {
      const edge = routeEdge(index, endpoint.id);
      const handler = edge ? nodes.get(edge.source) : undefined;
      return {
        label: endpoint.name,
        detail: handler
          ? `${edge?.confidence === "inferred" ? "Inferred" : "Verified"} handler ${handler.name}${handler.path ? ` in ${handler.path}` : ""}`
          : "Endpoint node without a resolved handler.",
        nodeId: endpoint.id,
        ...(endpoint.path ? { path: endpoint.path } : {}),
        ...(edge
          ? { confidence: edge.confidence, evidence: edge.evidence }
          : {}),
      };
    });
  return {
    id: "api",
    title: "API structure",
    summary: items.length
      ? "Supported Next.js and Express route conventions discovered in source."
      : "No supported API route convention was discovered.",
    items,
    ...(items.length
      ? {}
      : {
          limitation:
            "Only Next.js App Router exports, Pages API files, and conventional Express router calls are recognized.",
        }),
  };
}

function dataSection(
  graph: KnowledgeGraph,
  nodes: ReadonlyMap<string, GraphNode>,
): OnboardingSection {
  const items: OnboardingItem[] = [];
  const seen = new Set<string>();
  for (const edge of graph.edges) {
    if (edge.kind !== "imports" && edge.kind !== "dynamic-imports") continue;
    const target = nodes.get(edge.target);
    const source = nodes.get(edge.source);
    if (
      !target ||
      target.kind !== "external-package" ||
      !isDataPackage(target.name) ||
      !source
    )
      continue;
    if (seen.has(source.id)) continue;
    seen.add(source.id);
    items.push({
      label: source.name,
      detail: `Imports ${target.name}. This is a library-import signal, not proof of a persistence layer.`,
      nodeId: source.id,
      ...(source.path ? { path: source.path } : {}),
      confidence: edge.confidence,
      evidence: edge.evidence,
    });
  }
  items.sort((a, b) => a.label.localeCompare(b.label));
  return {
    id: "data-access",
    title: "Data access layers",
    summary: items.length
      ? "Modules that import a recognized database or ORM package."
      : "No supported data-access library import was discovered.",
    items,
    ...(items.length
      ? {}
      : {
          limitation:
            "Detection is limited to direct imports of known database and ORM packages. Custom wrappers are not inferred.",
        }),
  };
}

function testSection(graph: KnowledgeGraph): OnboardingSection {
  const files = graph.nodes
    .filter(
      (node) => node.kind === "file" && node.path && isTestPath(node.path),
    )
    .sort((a, b) => (a.path ?? "").localeCompare(b.path ?? ""));
  const directories = unique(files.map((file) => directoryOf(file.path ?? "")));
  return {
    id: "tests",
    title: "Testing structure",
    summary: files.length
      ? `${files.length} indexed test file${files.length === 1 ? "" : "s"} across ${directories.length} director${directories.length === 1 ? "y" : "ies"}.`
      : "No test files matching *.test.*, *.spec.*, tests/, or __tests__/ were indexed.",
    items: files.slice(0, 30).map((file) => ({
      label: file.path ?? file.name,
      detail: "Matched a supported test filename or directory convention.",
      nodeId: file.id,
      ...(file.path ? { path: file.path } : {}),
      confidence: "inferred" as const,
    })),
  };
}

function readingOrder(
  graph: KnowledgeGraph,
  nodes: ReadonlyMap<string, GraphNode>,
): ReadingStep[] {
  const steps: ReadingStep[] = [];
  const seen = new Set<string>();
  const push = (step: ReadingStep) => {
    const key = step.nodeId ?? step.path ?? step.label;
    if (seen.has(key)) return;
    seen.add(key);
    steps.push(step);
  };
  for (const entry of graph.repository.entryPoints) {
    const moduleNode = nodes.get(`module:${entry}`);
    push({
      label: entry,
      reason: "Start with a detected entry point.",
      ...(moduleNode ? { nodeId: moduleNode.id } : {}),
      path: entry,
    });
  }
  const index = GraphIndex.for(graph);
  const modules = graph.nodes
    .filter(
      (node) => node.kind === "module" && node.path && !isTestPath(node.path),
    )
    .map((node) => ({
      node,
      degree:
        (index.incoming.get(node.id)?.length ?? 0) +
        (index.outgoing.get(node.id)?.length ?? 0),
    }))
    .sort((a, b) => b.degree - a.degree || a.node.id.localeCompare(b.node.id));
  for (const { node } of modules.slice(0, 5)) {
    push({
      label: node.path ?? node.name,
      reason: "High static connectivity among indexed modules.",
      nodeId: node.id,
      ...(node.path ? { path: node.path } : {}),
    });
  }
  for (const endpoint of graph.nodes.filter(
    (node) => node.kind === "api-endpoint",
  )) {
    const edge = routeEdge(index, endpoint.id);
    const handler = edge ? nodes.get(edge.source) : undefined;
    if (!handler?.path) continue;
    push({
      label: handler.path,
      reason: `Read the handler for ${endpoint.name}.`,
      nodeId: handler.id,
      path: handler.path,
    });
  }
  for (const file of graph.nodes.filter(
    (node) => node.kind === "file" && node.path && isTestPath(node.path),
  )) {
    if (steps.length >= 12) break;
    push({
      label: file.path ?? file.name,
      reason: "Test files show supported usage of nearby modules.",
      nodeId: file.id,
      ...(file.path ? { path: file.path } : {}),
    });
  }
  return steps.slice(0, 12);
}

function routeEdge(index: GraphIndex, endpointId: string) {
  return index.incoming
    .get(endpointId)
    ?.find((edge) => edge.kind === "handles-route");
}

function isDataPackage(name: string): boolean {
  return DATA_PACKAGES.has(name) || name.startsWith("@prisma/");
}

function directoryOf(filePath: string): string {
  const separator = filePath.lastIndexOf("/");
  return separator < 0 ? "." : filePath.slice(0, separator);
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}
