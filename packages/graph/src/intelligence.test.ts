import { describe, expect, it } from "vitest";
import type {
  GraphEdge,
  GraphNode,
  KnowledgeGraph,
  RepositoryMetadata,
  RepositoryStatistics,
} from "@insiderepo/shared";
import {
  buildOnboardingGuide,
  compareArchitectures,
  exploreStaticCallPaths,
  exportDiagramJson,
  exportMermaid,
  exportSvg,
  GraphSearchIndex,
  IMPACT_LIMITATION,
  inspectChangeImpact,
  listCallStartNodes,
} from "./index";

const node = (
  id: string,
  kind: GraphNode["kind"],
  extra: Partial<GraphNode> = {},
): GraphNode => ({ id, kind, name: extra.name ?? id, ...extra });

const edge = (
  source: string,
  target: string,
  kind: GraphEdge["kind"] = "imports",
  extra: Partial<GraphEdge> = {},
): GraphEdge => ({
  id: extra.id ?? `${kind}:${source}->${target}`,
  source,
  target,
  kind,
  confidence: extra.confidence ?? "verified",
  provenance: extra.provenance ?? "syntax",
  evidence: extra.evidence ?? [{ file: `${source}.ts`, line: 1, column: 1 }],
  ...(extra.metadata ? { metadata: extra.metadata } : {}),
});

const repository = (
  entryPoints: readonly string[] = [],
): RepositoryMetadata => ({
  name: "fixture",
  root: "/fixture",
  isMonorepo: false,
  workspaces: [],
  frameworks: [],
  entryPoints,
});

const statistics = (): RepositoryStatistics => ({
  discoveredFiles: 1,
  analyzedFiles: 1,
  skippedFiles: 0,
  sourceBytes: 1,
  lines: 1,
  directories: 1,
  functions: 1,
  classes: 0,
  interfaces: 0,
  typeAliases: 0,
  methods: 0,
  calls: 0,
  moduleDependencies: 0,
  externalDependencies: 0,
  unresolvedReferences: 0,
  apiEndpoints: 0,
  cyclomaticComplexity: 1,
});

function graph(
  nodes: readonly GraphNode[],
  edges: readonly GraphEdge[],
  entryPoints: readonly string[] = [],
): KnowledgeGraph {
  return {
    schemaVersion: "1.0.0",
    analysisVersion: "test",
    generatedAt: "2026-01-01T00:00:00.000Z",
    repository: repository(entryPoints),
    statistics: statistics(),
    nodes,
    edges,
    diagnostics: [],
  };
}

describe("change impact", () => {
  const nodes = [
    node("module:c", "module", { path: "src/c.ts" }),
    node("module:b", "module", { path: "src/b.ts" }),
    node("module:a", "module", { path: "src/a.ts" }),
    node("file:src/c.test.ts", "file", { path: "src/c.test.ts" }),
    node("module:src/c.test.ts", "module", { path: "src/c.test.ts" }),
    node("file:src/c.spec.ts", "file", { path: "src/c.spec.ts" }),
  ];
  const edges = [
    edge("module:a", "module:b"),
    edge("module:b", "module:c"),
    edge("module:c", "module:a"),
    edge("module:src/c.test.ts", "module:c"),
  ];

  it("separates direct dependents, transitive dependents, evidence, and cycles", () => {
    const report = inspectChangeImpact({ nodes, edges }, "module:c", {
      maxDepth: 2,
    });
    expect(report.direct.map((item) => item.nodeId).sort()).toEqual([
      "module:b",
      "module:src/c.test.ts",
    ]);
    expect(report.transitive.map((item) => item.nodeId)).toEqual(["module:a"]);
    expect(
      report.direct.find((item) => item.nodeId === "module:b")?.steps[0],
    ).toMatchObject({
      from: "module:b",
      to: "module:c",
      evidence: [{ file: "module:b.ts", line: 1, column: 1 }],
    });
    expect(
      report.cycles.some((cycle) => cycle.nodeIds.includes("module:a")),
    ).toBe(true);
    expect(report.limitation).toBe(IMPACT_LIMITATION);
  });

  it("discovers importing tests and filename conventions without treating them as proof", () => {
    const report = inspectChangeImpact({ nodes, edges }, "module:c");
    expect(report.relatedTests).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          nodeId: "module:src/c.test.ts",
          match: "imports-selection",
          confidence: "verified",
        }),
        expect.objectContaining({
          nodeId: "file:src/c.spec.ts",
          match: "filename-convention",
          confidence: "inferred",
          evidence: [],
        }),
      ]),
    );
  });

  it("stops at the configured depth and does not follow unresolved calls", () => {
    const unresolved = edge("module:a", "module:c", "calls", {
      confidence: "unresolved",
      id: "unresolved-call",
    });
    const report = inspectChangeImpact(
      { nodes, edges: [edge("module:b", "module:c"), unresolved] },
      "module:c",
      { maxDepth: 1 },
    );
    expect(report.direct.map((item) => item.nodeId)).toEqual(["module:b"]);
    expect(report.transitive).toEqual([]);
    expect(report.truncated).toBe(false);
  });
});

describe("static call paths", () => {
  const nodes = [
    node("module:src/index.ts", "module", { path: "src/index.ts" }),
    node("fn:start", "function", {
      name: "start",
      path: "src/index.ts",
      source: { file: "src/index.ts", line: 1, column: 1, endLine: 8 },
    }),
    node("fn:helper", "function", { name: "helper", path: "src/lib.ts" }),
    node("fn:other", "function", { name: "other", path: "src/lib.ts" }),
    node("unresolved:missing", "unresolved-reference", { name: "missing" }),
  ];
  const edges = [
    edge("repository:root", "module:src/index.ts", "entry-point", {
      evidence: [],
      provenance: "manifest",
    }),
    edge("fn:start", "fn:helper", "calls"),
    edge("fn:start", "fn:other", "calls", { id: "calls:start->other" }),
    edge("fn:helper", "fn:start", "calls", { id: "calls:helper->start" }),
    edge("fn:start", "unresolved:missing", "calls", {
      confidence: "unresolved",
      metadata: { specifier: "missing" },
    }),
  ];
  const knowledge = graph(nodes, edges, ["src/index.ts"]);
  knowledge.diagnostics = [
    {
      code: "call-unsupported",
      severity: "info",
      message: "This call is not an unambiguous identifier.",
      path: "src/index.ts",
      source: { file: "src/index.ts", line: 4, column: 3 },
    },
  ];

  it("lists entry points and enumerates resolved paths without looping cycles", () => {
    expect(listCallStartNodes(knowledge).map((item) => item.id)).toContain(
      "fn:start",
    );
    const exploration = exploreStaticCallPaths(knowledge, "fn:start", {
      maxDepth: 4,
      maxPaths: 10,
    });
    expect(exploration.limitation).toMatch(/not observed runtime traces/);
    expect(exploration.isEntryPoint).toBe(true);
    expect(exploration.paths.length).toBeGreaterThan(0);
    expect(
      exploration.paths.every((path) => path.confidence === "verified"),
    ).toBe(true);
    expect(
      exploration.paths.some(
        (path) => path.nodeIds.join(">") === "fn:start>fn:other",
      ),
    ).toBe(true);
    expect(exploration.cyclesStopped.map((step) => step.edgeId)).toContain(
      "calls:helper->start",
    );
    expect(exploration.unresolved).toEqual([
      expect.objectContaining({
        status: "unresolved",
        callee: "missing",
        confidence: "unresolved",
      }),
    ]);
    expect(exploration.unsupported).toEqual([
      expect.objectContaining({ status: "unsupported", from: "fn:start" }),
    ]);
  });
});

describe("onboarding guide", () => {
  it("builds an evidence-backed guide and says when data access is absent", () => {
    const knowledge = graph(
      [
        node("file:package.json", "file", { path: "package.json" }),
        node("module:src/index.ts", "module", { path: "src/index.ts" }),
        node("file:src/index.ts", "file", { path: "src/index.ts" }),
        node("api:get", "api-endpoint", { name: "GET /users", path: "/users" }),
        node("fn:list", "function", {
          name: "listUsers",
          path: "src/index.ts",
        }),
      ],
      [
        edge("repository:root", "module:src/index.ts", "entry-point", {
          evidence: [],
          provenance: "manifest",
        }),
        edge("fn:list", "api:get", "handles-route", {
          confidence: "inferred",
          provenance: "framework-convention",
        }),
      ],
      ["src/index.ts"],
    );
    const guide = buildOnboardingGuide(knowledge);
    expect(guide.disclaimer).toMatch(/without an AI service/);
    expect(
      guide.sections.find((section) => section.id === "entry-points")?.items,
    ).toEqual([
      expect.objectContaining({
        path: "src/index.ts",
        nodeId: "module:src/index.ts",
      }),
    ]);
    expect(
      guide.sections.find((section) => section.id === "configuration")?.items,
    ).toEqual([expect.objectContaining({ path: "package.json" })]);
    expect(
      guide.sections.find((section) => section.id === "api")?.items[0]?.detail,
    ).toMatch(/listUsers/);
    expect(
      guide.sections.find((section) => section.id === "data-access")?.summary,
    ).toMatch(/No supported data-access/);
    expect(guide.readingOrder[0]?.path).toBe("src/index.ts");
  });
});

describe("architecture comparison", () => {
  it("reports added symbols, dependency changes, and new cycles", () => {
    const base = graph(
      [node("module:a", "module", { name: "a", path: "a.ts" })],
      [],
    );
    const head = graph(
      [
        node("module:a", "module", { name: "a", path: "a.ts" }),
        node("module:b", "module", { name: "b", path: "b.ts" }),
        node("file:b.ts", "file", { path: "b.ts" }),
        node("fn:beta", "function", { name: "beta", path: "b.ts" }),
      ],
      [
        edge("module:a", "module:b"),
        edge("module:b", "module:a", "imports", { id: "imports:b->a" }),
      ],
    );
    const comparison = compareArchitectures(base, head, {
      baseLabel: "HEAD~1",
      headLabel: "HEAD",
    });
    expect(comparison.addedFiles.map((item) => item.path)).toEqual(["b.ts"]);
    expect(comparison.addedSymbols.map((item) => item.name).sort()).toEqual([
      "b",
      "beta",
    ]);
    expect(comparison.changedDependencies).toEqual([
      expect.objectContaining({
        nodeId: "module:a",
        addedTargets: [{ nodeId: "module:b", name: "b" }],
      }),
    ]);
    expect(comparison.addedRelationships.map((item) => item.id).sort()).toEqual(
      ["imports:b->a", "imports:module:a->module:b"],
    );
    expect(comparison.introducedCycles).toHaveLength(1);
    expect(
      comparison.projection.nodes.map((item) => item.metadata?.change),
    ).toEqual(expect.arrayContaining(["added", "changed"]));
    expect(comparison.limitation).toMatch(/static analysis graphs/);
  });

  it("keeps uniquely named moved declarations and reports ambiguous ones", () => {
    const fn = (id: string, name: string, line: number) =>
      node(id, "function", {
        name,
        path: "a.ts",
        source: { file: "a.ts", line, column: 1 },
      });
    const base = graph(
      [fn("fn:a.ts:1", "solo", 1), fn("fn:a.ts:5", "twin", 5)],
      [edge("fn:a.ts:1", "fn:a.ts:5", "calls")],
    );
    const head = graph(
      [
        fn("fn:a.ts:3", "solo", 3),
        fn("fn:a.ts:7", "twin", 7),
        fn("fn:a.ts:9", "twin", 9),
      ],
      [],
    );
    const comparison = compareArchitectures(base, head, {
      baseLabel: "base",
      headLabel: "head",
    });
    expect(comparison.addedSymbols.map((item) => item.id)).toEqual([
      "fn:a.ts:7",
      "fn:a.ts:9",
    ]);
    expect(comparison.removedSymbols.map((item) => item.id)).toEqual([
      "fn:a.ts:5",
    ]);
  });

  it("diffs dependency targets per symbol and ignores unresolved edges", () => {
    const nodes = ["a", "b", "c"].map((id) =>
      node(`module:${id}`, "module", { name: id, path: `${id}.ts` }),
    );
    const base = graph(nodes, [edge("module:a", "module:b")]);
    const head = graph(nodes, [
      edge("module:a", "module:c"),
      edge("module:b", "module:c", "imports", { confidence: "unresolved" }),
    ]);
    const comparison = compareArchitectures(base, head, {
      baseLabel: "base",
      headLabel: "head",
    });
    expect(comparison.changedDependencies).toEqual([
      expect.objectContaining({
        nodeId: "module:a",
        addedTargets: [{ nodeId: "module:c", name: "c" }],
        removedTargets: [{ nodeId: "module:b", name: "b" }],
      }),
    ]);
  });
});

describe("search and diagram export", () => {
  const nodes = [
    node("file:src/users.ts", "file", {
      name: "users.ts",
      path: "src/users.ts",
    }),
    node("fn:listUsers", "function", {
      name: "listUsers",
      path: "src/users.ts",
    }),
    node("iface:User", "interface", { name: "User", path: "src/types.ts" }),
    node("api:get", "api-endpoint", { name: "GET /users", path: "/users" }),
  ];
  const edges = [edge("fn:listUsers", "api:get", "handles-route")];

  it("ranks indexed symbols and ignores unrelated kinds", () => {
    const index = new GraphSearchIndex({ nodes });
    expect(index.search("list").map((hit) => hit.name)).toEqual(["listUsers"]);
    expect(index.search("users").map((hit) => hit.kind)).toEqual(
      expect.arrayContaining(["file", "function", "api-endpoint"]),
    );
    expect(index.search("/users")[0]?.kind).toBe("api-endpoint");
    expect(index.search("")).toEqual([]);
    expect(
      index.search("user", { kinds: ["interface"] }).map((hit) => hit.kind),
    ).toEqual(["interface"]);
  });

  it("exports only the supplied filtered nodes and marks the selection", () => {
    const input = {
      title: "Filtered view",
      nodes: nodes.slice(0, 2),
      edges: [] as GraphEdge[],
      selectedNodeId: "fn:listUsers",
      marks: new Map([["fn:listUsers", "impact" as const]]),
      note: "Current filters applied.",
    };
    const mermaid = exportMermaid(input);
    expect(mermaid).toContain("listUsers");
    expect(mermaid).not.toContain("GET /users");
    expect(mermaid).toContain("impact");
    const svg = exportSvg(input);
    expect(svg).toContain("listUsers");
    expect(svg).not.toContain("GET /users");
    expect(svg).toContain(">impact<");
    const parsed = JSON.parse(exportDiagramJson(input)) as {
      nodes: { id: string }[];
      selectedNodeId: string;
    };
    expect(parsed.nodes.map((item) => item.id)).toEqual([
      "file:src/users.ts",
      "fn:listUsers",
    ]);
    expect(parsed.selectedNodeId).toBe("fn:listUsers");
    expect(edges).toHaveLength(1);
  });

  it("neutralizes markup and control characters from repository names", () => {
    const hostile = node("file:x", "file", {
      name: 'a"]<img src=x onerror=alert(1)>\n`b`',
      path: "src/\u0001evil<script>.ts",
    });
    const input = { title: "<t>", nodes: [hostile], edges: [] };
    const mermaid = exportMermaid(input);
    const label = mermaid.split("\n").find((line) => line.includes("img"));
    expect(label).toBeDefined();
    for (const character of ["<", ">", "`", "\u0001"])
      expect(label).not.toContain(character);
    expect(label?.match(/"/g)).toHaveLength(2);
    const svg = exportSvg(input);
    expect(svg).not.toContain("<img");
    expect(svg).not.toContain("<script");
    expect(svg).not.toContain("\u0001");
    expect(svg).toContain("&lt;img");
  });
});
