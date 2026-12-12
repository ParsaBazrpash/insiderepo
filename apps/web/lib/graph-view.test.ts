import type { GraphEdge, GraphNode, KnowledgeGraph } from "@insiderepo/shared";
import { describe, expect, it } from "vitest";
import { projectGraph, type GraphFilters } from "./graph-view";

const filters: GraphFilters = {
  confidence: new Set(["verified", "inferred", "unresolved"]),
  showExternal: true,
  showUnresolved: true,
  languages: new Set(["javascript", "typescript"]),
  detailLevel: 3,
  impactDepth: 2,
  callDepth: 3,
};

const directory = (path: string): GraphNode => ({
  id: `directory:${path}`,
  kind: "directory",
  name: path.split("/").at(-1) ?? path,
  path,
});

const contains = (source: string, target: string): GraphEdge => ({
  id: `contains:${source}->${target}`,
  source,
  target,
  kind: "contains",
  confidence: "verified",
  provenance: "filesystem",
  evidence: [],
});

function hierarchy(): KnowledgeGraph {
  const files = ["index.ts", "src/a.ts", "src2/b.ts", "src/deep/nested/c.ts"];
  const directories = ["src", "src2", "src/deep", "src/deep/nested"];
  const nodes: GraphNode[] = [
    { id: "repository:root", kind: "repository", name: "fixture", path: "." },
    ...directories.map(directory),
    ...files.flatMap((file): GraphNode[] => [
      { id: `file:${file}`, kind: "file", name: file, path: file },
      { id: `module:${file}`, kind: "module", name: file, path: file },
    ]),
  ];
  const parentOf = (value: string) => {
    const separator = value.lastIndexOf("/");
    return separator < 0
      ? "repository:root"
      : `directory:${value.slice(0, separator)}`;
  };
  const edges = [
    ...directories.map((item) => contains(parentOf(item), `directory:${item}`)),
    ...files.map((file) => contains(parentOf(file), `file:${file}`)),
  ];
  return {
    schemaVersion: "1.0.0",
    analysisVersion: "test",
    generatedAt: "2026-01-01T00:00:00.000Z",
    repository: {
      name: "fixture",
      root: "/fixture",
      isMonorepo: false,
      workspaces: [],
      frameworks: [],
      entryPoints: [],
    },
    statistics: {
      discoveredFiles: 4,
      analyzedFiles: 4,
      skippedFiles: 0,
      sourceBytes: 1,
      lines: 4,
      directories: 4,
      functions: 0,
      classes: 0,
      interfaces: 0,
      typeAliases: 0,
      methods: 0,
      calls: 0,
      moduleDependencies: 0,
      externalDependencies: 0,
      unresolvedReferences: 0,
      apiEndpoints: 0,
      cyclomaticComplexity: 0,
    },
    nodes,
    edges,
    diagnostics: [],
  };
}

describe("architecture projection", () => {
  it("expands only the direct children of an expanded directory", () => {
    const projection = projectGraph(hierarchy(), "architecture", filters, {
      expandedGroups: new Set(["directory:src"]),
    });
    expect(projection.nodes.map((node) => node.id).sort()).toEqual([
      "directory:src",
      "directory:src/deep",
      "directory:src2",
      "module:index.ts",
      "module:src/a.ts",
      "repository:root",
    ]);
  });

  it("attaches visible modules to their directory", () => {
    const projection = projectGraph(hierarchy(), "architecture", filters, {
      expandedGroups: new Set(["directory:src"]),
    });
    const parents = new Map(
      projection.edges.map((edge) => [edge.target, edge.source]),
    );
    expect(parents.get("module:src/a.ts")).toBe("directory:src");
    expect(parents.get("module:index.ts")).toBe("repository:root");
    expect(parents.get("directory:src/deep")).toBe("directory:src");
  });
});
