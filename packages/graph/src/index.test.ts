import { describe, expect, it } from "vitest";
import type { GraphEdge, GraphNode, KnowledgeGraph } from "@insiderepo/shared";
import {
  analyzeChangeImpact,
  findDependencyCycles,
  GraphIndex,
  groupModules,
  serializeGraph,
} from "./index";

const edge = (
  source: string,
  target: string,
  kind: GraphEdge["kind"] = "imports",
): GraphEdge => ({
  id: `${source}-${target}`,
  source,
  target,
  kind,
  confidence: "verified",
  provenance: "syntax",
  evidence: [],
});

describe("findDependencyCycles", () => {
  it("returns a canonical cycle without duplicates", () => {
    expect(
      findDependencyCycles([edge("a", "b"), edge("b", "c"), edge("c", "a")]),
    ).toEqual([{ nodeIds: ["a", "b", "c"], edgeIds: ["a-b", "b-c", "c-a"] }]);
  });

  it("ignores containment relationships", () => {
    expect(
      findDependencyCycles([edge("a", "b", "contains"), edge("b", "a")]),
    ).toEqual([]);
  });

  it("finds self cycles and ignores unresolved edges", () => {
    const unresolved = { ...edge("x", "x"), confidence: "unresolved" as const };
    expect(findDependencyCycles([edge("a", "a"), unresolved])).toEqual([
      { nodeIds: ["a"], edgeIds: ["a-a"] },
    ]);
  });

  it("caches results per edge array without sharing mutable cycles", () => {
    const edges = [edge("a", "b"), edge("b", "a"), edge("c", "c")];
    const first = findDependencyCycles(edges);
    first[0]?.nodeIds.push("tampered");
    const second = findDependencyCycles(edges);
    expect(second).toEqual([
      { nodeIds: ["a", "b"], edgeIds: ["a-b", "b-a"] },
      { nodeIds: ["c"], edgeIds: ["c-c"] },
    ]);
    expect(findDependencyCycles([edge("a", "b")])).toEqual([]);
  });

  it("handles large dependency chains without recursive stack growth", () => {
    const count = 12_000;
    const largeCycle = Array.from({ length: count }, (_, index) =>
      edge(`n${index}`, `n${(index + 1) % count}`),
    );
    const cycles = findDependencyCycles(largeCycle);
    expect(cycles).toHaveLength(1);
    expect(cycles[0]?.nodeIds).toHaveLength(count);
  });
});

describe("GraphIndex and impact analysis", () => {
  const nodes: GraphNode[] = ["a", "b", "c"].map((id) => ({
    id,
    kind: "module",
    name: id,
    path: `src/${id}.ts`,
  }));
  const edges = [edge("a", "b"), edge("b", "c")];
  const graph = { nodes, edges };

  it("shares one index per immutable graph", () => {
    expect(GraphIndex.for(graph)).toBe(GraphIndex.for(graph));
    expect(GraphIndex.for({ nodes, edges: [...edges] })).not.toBe(
      GraphIndex.for(graph),
    );
  });

  it("supports direct, transitive, and reverse dependency lookup", () => {
    const index = new GraphIndex(graph);
    expect(index.directDependencies("a").map((node) => node.id)).toEqual(["b"]);
    expect(index.transitiveDependencies("a").map((node) => node.id)).toEqual([
      "b",
      "c",
    ]);
    expect(index.reverseDependencies("c").map((node) => node.id)).toEqual([
      "b",
    ]);
  });

  it("returns evidence paths for bounded change impact", () => {
    expect(analyzeChangeImpact(graph, "c").impacted).toEqual([
      { nodeId: "b", depth: 1, path: ["c", "b"] },
      { nodeId: "a", depth: 2, path: ["c", "b", "a"] },
    ]);
  });

  it("groups modules by package or directory", () => {
    const grouped = groupModules([
      {
        id: "m",
        kind: "module",
        name: "m",
        path: "packages/core/src/index.ts",
      },
    ]);
    expect([...grouped.keys()]).toEqual(["packages/core"]);
  });

  it("serializes graphs in stable node and edge order", () => {
    const knowledgeGraph: KnowledgeGraph = {
      schemaVersion: "1.0.0",
      analysisVersion: "test",
      generatedAt: "2026-01-01T00:00:00.000Z",
      repository: {
        name: "test",
        root: "/test",
        isMonorepo: false,
        workspaces: [],
        frameworks: [],
        entryPoints: [],
      },
      statistics: {
        discoveredFiles: 0,
        analyzedFiles: 0,
        skippedFiles: 0,
        sourceBytes: 0,
        lines: 0,
        directories: 0,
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
      nodes: [nodes[2]!, nodes[0]!, nodes[1]!],
      edges: [edges[1]!, edges[0]!],
      diagnostics: [],
    };
    const serialized = serializeGraph(knowledgeGraph);
    expect(serialized.indexOf('"id": "a"')).toBeLessThan(
      serialized.indexOf('"id": "b"'),
    );
    expect(JSON.parse(serialized)).toMatchObject({ schemaVersion: "1.0.0" });
  });
});
