import path from "node:path";
import { describe, expect, it } from "vitest";
import { analyzeRepository } from "./repository-analyzer";

const fixture = (name: string) =>
  path.resolve(import.meta.dirname, "../../../tests/fixtures", name);
const moduleId = (file: string) => `module:${file}`;

describe("repository static analysis", () => {
  it("extracts declarations, imports, calls, inheritance, evidence, statistics, and entry points", async () => {
    const graph = await analyzeRepository(fixture("simple-typescript"), {
      generatedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(graph.schemaVersion).toBe("1.0.0");
    expect(graph.repository.entryPoints).toEqual(["src/index.ts"]);
    expect(
      graph.nodes.some(
        (node) => node.kind === "function" && node.name === "formatName",
      ),
    ).toBe(true);
    expect(
      graph.nodes.some(
        (node) => node.kind === "interface" && node.name === "GreetingTarget",
      ),
    ).toBe(true);
    expect(
      graph.nodes.some(
        (node) => node.kind === "type" && node.name === "Greeting",
      ),
    ).toBe(true);
    expect(
      graph.edges.some(
        (edge) =>
          edge.kind === "imports" &&
          edge.source === moduleId("src/index.ts") &&
          edge.target === moduleId("src/services/index.ts") &&
          edge.confidence === "verified" &&
          edge.evidence[0]?.line === 1,
      ),
    ).toBe(true);
    expect(
      graph.edges.some(
        (edge) =>
          edge.kind === "dynamic-imports" &&
          edge.target === moduleId("src/services/greeter.ts"),
      ),
    ).toBe(true);
    expect(
      graph.edges.some(
        (edge) =>
          edge.kind === "re-exports" &&
          edge.source === moduleId("src/services/index.ts") &&
          edge.target === moduleId("src/services/greeter.ts"),
      ),
    ).toBe(true);
    expect(
      graph.edges.some(
        (edge) =>
          edge.kind === "calls" &&
          graph.nodes.find((node) => node.id === edge.source)?.name ===
            "normalize" &&
          graph.nodes.find((node) => node.id === edge.target)?.name ===
            "formatName",
      ),
    ).toBe(true);
    expect(
      graph.edges.some(
        (edge) =>
          edge.kind === "extends" &&
          graph.nodes.find((node) => node.id === edge.target)?.name ===
            "BaseGreeter",
      ),
    ).toBe(true);
    expect(graph.statistics.functions).toBeGreaterThanOrEqual(2);
    expect(graph.statistics.classes).toBe(2);
    expect(graph.statistics.cyclomaticComplexity).toBeGreaterThanOrEqual(
      graph.statistics.functions + graph.statistics.methods,
    );
  });

  it.each([
    ["react-app", "react"],
    ["next-app", "nextjs"],
    ["express-api", "express"],
  ] as const)(
    "detects the %s framework from manifests",
    async (name, framework) => {
      const graph = await analyzeRepository(fixture(name));
      expect(
        graph.repository.frameworks.some(
          (item) => item.name === framework && item.confidence === "verified",
        ),
      ).toBe(true);
    },
  );

  it("extracts Next.js and Express API endpoints without executing application code", async () => {
    const next = await analyzeRepository(fixture("next-app"));
    expect(
      next.nodes
        .filter((node) => node.kind === "api-endpoint")
        .map((node) => node.name),
    ).toEqual(
      expect.arrayContaining([
        "GET /api/users/:id",
        "DELETE /api/users/:id",
        "ANY /api/health",
      ]),
    );
    const express = await analyzeRepository(fixture("express-api"));
    expect(
      express.nodes
        .filter((node) => node.kind === "api-endpoint")
        .map((node) => node.name),
    ).toEqual(expect.arrayContaining(["GET /users", "POST /users"]));
    const usersEndpoint = express.nodes.find(
      (node) => node.kind === "api-endpoint" && node.name === "GET /users",
    );
    expect(
      express.edges.some(
        (edge) =>
          edge.kind === "handles-route" &&
          edge.target === usersEndpoint?.id &&
          express.nodes.find((node) => node.id === edge.source)?.name ===
            "listUsers",
      ),
    ).toBe(true);
  });

  it("supports CommonJS require and export relationships", async () => {
    const graph = await analyzeRepository(fixture("node-commonjs"));
    expect(graph.repository.entryPoints).toEqual(["index.js"]);
    expect(
      graph.edges.some(
        (edge) =>
          edge.kind === "imports" &&
          edge.source === moduleId("index.js") &&
          edge.target === moduleId("lib.js"),
      ),
    ).toBe(true);
    expect(
      graph.edges.some(
        (edge) =>
          edge.kind === "re-exports" &&
          edge.source === moduleId("bridge.js") &&
          edge.target === moduleId("lib.js"),
      ),
    ).toBe(true);
    expect(
      graph.nodes.some(
        (node) => node.kind === "function" && node.name === "main",
      ),
    ).toBe(true);
    expect(
      graph.edges.some(
        (edge) =>
          edge.kind === "calls" &&
          graph.nodes.find((node) => node.id === edge.source)?.name ===
            "main" &&
          graph.nodes.find((node) => node.id === edge.target)?.name ===
            "helper",
      ),
    ).toBe(true);
  });

  it("detects workspaces and resolves workspace package imports", async () => {
    const graph = await analyzeRepository(fixture("monorepo"));
    expect(graph.repository.isMonorepo).toBe(true);
    expect(graph.repository.packageManager).toBe("pnpm");
    expect(
      graph.repository.workspaces.map((workspace) => workspace.name),
    ).toEqual(["@fixture/api", "@fixture/shared"]);
    expect(
      graph.repository.frameworks.some(
        (framework) => framework.name === "express",
      ),
    ).toBe(false);
    expect(
      graph.edges.some(
        (edge) =>
          edge.source === moduleId("packages/api/src/index.ts") &&
          edge.target === moduleId("packages/shared/src/index.ts") &&
          edge.confidence === "verified",
      ),
    ).toBe(true);
  });

  it("resolves TypeScript path aliases", async () => {
    const graph = await analyzeRepository(fixture("path-aliases"));
    expect(
      graph.edges.some(
        (edge) =>
          edge.source === moduleId("src/index.ts") &&
          edge.target === moduleId("src/lib/value.ts") &&
          edge.kind === "imports",
      ),
    ).toBe(true);
  });

  it("builds verified module edges for circular repositories", async () => {
    const graph = await analyzeRepository(fixture("circular"));
    const internalImports = graph.edges.filter(
      (edge) => edge.kind === "imports" && edge.target.startsWith("module:"),
    );
    expect(internalImports).toHaveLength(3);
    expect(
      internalImports.every((edge) => edge.confidence === "verified"),
    ).toBe(true);
  });

  it("preserves unresolved imports instead of inventing relationships", async () => {
    const graph = await analyzeRepository(fixture("unresolved-imports"));
    expect(
      graph.nodes.some(
        (node) =>
          node.kind === "unresolved-reference" &&
          node.name === "./does-not-exist",
      ),
    ).toBe(true);
    expect(graph.edges.some((edge) => edge.confidence === "unresolved")).toBe(
      true,
    );
    expect(
      graph.diagnostics.some(
        (diagnostic) => diagnostic.code === "module-unresolved",
      ),
    ).toBe(true);
    expect(
      graph.diagnostics.some(
        (diagnostic) => diagnostic.code === "dynamic-import-nonliteral",
      ),
    ).toBe(true);
  });

  it("reports malformed source and continues analysis", async () => {
    const graph = await analyzeRepository(fixture("malformed-source"));
    expect(
      graph.diagnostics.some(
        (diagnostic) => diagnostic.code === "syntax-error",
      ),
    ).toBe(true);
    expect(
      graph.nodes.some(
        (node) => node.kind === "file" && node.path === "src/broken.ts",
      ),
    ).toBe(true);
  });

  it("records resolved, unresolved, and unsupported calls without inventing targets", async () => {
    const graph = await analyzeRepository(fixture("call-paths"));
    const nameOf = (id: string) =>
      graph.nodes.find((node) => node.id === id)?.name;
    expect(
      graph.edges.some(
        (edge) =>
          edge.kind === "calls" &&
          edge.confidence === "verified" &&
          nameOf(edge.source) === "start" &&
          nameOf(edge.target) === "helper",
      ),
    ).toBe(true);
    expect(
      graph.edges.some(
        (edge) =>
          edge.kind === "calls" &&
          edge.confidence === "unresolved" &&
          edge.metadata?.specifier === "missing" &&
          nameOf(edge.source) === "start",
      ),
    ).toBe(true);
    expect(
      graph.diagnostics.some(
        (diagnostic) =>
          diagnostic.code === "call-unresolved" &&
          diagnostic.message.includes("missing"),
      ),
    ).toBe(true);
    expect(
      graph.diagnostics.some(
        (diagnostic) =>
          diagnostic.code === "call-unsupported" &&
          diagnostic.source?.file === "src/index.ts",
      ),
    ).toBe(true);
    expect(
      graph.nodes.some(
        (node) => node.kind === "function" && node.name === "console",
      ),
    ).toBe(false);
  });

  it("reports observable progress phases", async () => {
    const phases: string[] = [];
    await analyzeRepository(fixture("simple-typescript"), {
      onProgress: (progress) => phases.push(progress.phase),
    });
    expect(phases).toEqual(
      expect.arrayContaining([
        "scanning",
        "detecting",
        "parsing",
        "resolving",
        "building",
        "complete",
      ]),
    );
  });
});
