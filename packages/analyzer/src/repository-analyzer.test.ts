import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { analyzeRepository } from "./repository-analyzer";

const fixture = (name: string) =>
  path.resolve(import.meta.dirname, "../../../tests/fixtures", name);
const moduleId = (file: string) => `module:${file}`;
const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

async function temporaryRepository(
  files: Record<string, string>,
): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), "insiderepo-analyzer-"));
  temporaryDirectories.push(root);
  for (const [file, contents] of Object.entries(files)) {
    const destination = path.join(root, ...file.split("/"));
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, contents, "utf8");
  }
  return root;
}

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

  it("records require member access, called requires, and bare requires as imports", async () => {
    const root = await temporaryRepository({
      "package.json": JSON.stringify({ dependencies: { debug: "4.0.0" } }),
      "lib/utils.js":
        "exports.methods = function methods() {};\nexports.etag = function etag() {};",
      "lib/setup.js": "module.exports = {};",
      "lib/app.js": [
        "var methods = require('./utils').methods;",
        "var log = require('debug')('app');",
        "require('./setup');",
        "function init() { methods(); }",
        "module.exports = init;",
      ].join("\n"),
    });
    const graph = await analyzeRepository(root);
    const imports = graph.edges
      .filter(
        (edge) =>
          edge.kind === "imports" && edge.source === moduleId("lib/app.js"),
      )
      .map((edge) => `${edge.target} ${edge.confidence}`)
      .sort();
    expect(imports).toEqual([
      "external:debug verified",
      "module:lib/setup.js verified",
      "module:lib/utils.js verified",
    ]);
    const methodsCall = graph.edges.find(
      (edge) =>
        edge.kind === "calls" &&
        graph.nodes.find((node) => node.id === edge.source)?.name === "init",
    );
    expect(methodsCall?.confidence).toBe("verified");
    expect(
      graph.nodes.find((node) => node.id === methodsCall?.target)?.source
        ?.file,
    ).toBe("lib/utils.js");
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

  it("finds Next.js routes in workspace apps, root routes, and renamed exports as inferred", async () => {
    const root = await temporaryRepository({
      "package.json": JSON.stringify({ private: true, workspaces: ["apps/*"] }),
      "apps/site/package.json": JSON.stringify({
        name: "site",
        dependencies: { next: "16.0.0" },
      }),
      "apps/site/app/route.ts": "export function GET() {}",
      "apps/site/app/api/items/route.ts":
        "const handler = () => null;\nexport { handler as POST };",
      "apps/site/app/api/legacy/route.ts":
        'export { GET } from "../../../lib/handlers";',
      "apps/site/lib/handlers.ts": "export function GET() {}",
      "apps/site/pages/api/index.ts": "export default function h() {}",
    });
    const graph = await analyzeRepository(root);
    const endpoints = graph.nodes.filter(
      (node) => node.kind === "api-endpoint",
    );
    expect(endpoints.map((node) => node.name).sort()).toEqual([
      "ANY /api",
      "GET /",
      "GET /api/legacy",
      "POST /api/items",
    ]);
    const routeEdges = graph.edges.filter(
      (edge) => edge.kind === "handles-route",
    );
    expect(routeEdges).toHaveLength(4);
    expect(routeEdges.every((edge) => edge.confidence === "inferred")).toBe(
      true,
    );
    const legacy = endpoints.find((node) => node.name === "GET /api/legacy");
    const legacyHandler = routeEdges.find(
      (edge) => edge.target === legacy?.id,
    )?.source;
    expect(graph.nodes.find((node) => node.id === legacyHandler)?.path).toBe(
      "apps/site/lib/handlers.ts",
    );
  });

  it("links Express routes to imported handlers instead of inventing calls", async () => {
    const root = await temporaryRepository({
      "package.json": JSON.stringify({ dependencies: { express: "5.0.0" } }),
      "src/handlers.ts": "export function listItems() {}",
      "src/server.ts": [
        'import express from "express";',
        'import { listItems } from "./handlers";',
        'import { missing } from "./nowhere";',
        "const app = express();",
        'app.get("/items", listItems);',
        'app.post("/items", missing);',
      ].join("\n"),
    });
    const graph = await analyzeRepository(root);
    const nameOf = (id: string) =>
      graph.nodes.find((node) => node.id === id)?.name;
    const routeEdges = graph.edges
      .filter((edge) => edge.kind === "handles-route")
      .map((edge) => [nameOf(edge.source), nameOf(edge.target)]);
    expect(routeEdges).toEqual(
      expect.arrayContaining([
        ["listItems", "GET /items"],
        ["server.ts", "POST /items"],
      ]),
    );
    expect(
      graph.edges.some(
        (edge) => edge.kind === "calls" && edge.target.includes("listItems"),
      ),
    ).toBe(false);
    expect(
      graph.diagnostics.some(
        (diagnostic) => diagnostic.code === "route-handler-unresolved",
      ),
    ).toBe(true);
  });

  it("falls back to package resolution when a catch-all path alias does not match", async () => {
    const root = await temporaryRepository({
      "package.json": JSON.stringify({ dependencies: { zod: "3.0.0" } }),
      "tsconfig.json": JSON.stringify({
        compilerOptions: { baseUrl: ".", paths: { "*": ["src/*"] } },
      }),
      "src/lib/value.ts": "export const value = 1;",
      "src/index.ts":
        'import { z } from "zod";\nimport { value } from "lib/value";\nexport { z, value };',
    });
    const graph = await analyzeRepository(root);
    const imports = graph.edges.filter(
      (edge) =>
        edge.kind === "imports" && edge.source === "module:src/index.ts",
    );
    expect(
      imports.find((edge) => edge.target === "module:src/lib/value.ts")
        ?.confidence,
    ).toBe("verified");
    const zod = imports.find(
      (edge) =>
        graph.nodes.find((node) => node.id === edge.target)?.kind ===
        "external-package",
    );
    expect(zod?.confidence).not.toBe("unresolved");
    expect(
      graph.diagnostics.some(
        (diagnostic) => diagnostic.code === "module-unresolved",
      ),
    ).toBe(false);
  });

  it("resolves parent-directory and trailing-slash imports to index files", async () => {
    const root = await temporaryRepository({
      "package.json": JSON.stringify({ main: "index.js" }),
      "index.js": "module.exports = require('./lib/app');",
      "lib/app.js": "module.exports = function createApp() {};",
      "lib/util/index.js": "module.exports = {};",
      "test/app.js": "const app = require('..');\nconst again = require('../');",
      "examples/basic/index.js":
        "const app = require('../..');\nconst util = require('../../lib/util/');",
    });
    const graph = await analyzeRepository(root);
    const targetsOf = (file: string) => [
      ...new Set(
        graph.edges
          .filter(
            (edge) =>
              edge.kind === "imports" && edge.source === moduleId(file),
          )
          .map((edge) => `${edge.target} ${edge.confidence}`),
      ),
    ];
    expect(targetsOf("test/app.js")).toEqual(["module:index.js verified"]);
    expect(targetsOf("examples/basic/index.js")).toEqual([
      "module:index.js verified",
      "module:lib/util/index.js verified",
    ]);
    expect(
      graph.diagnostics.some(
        (diagnostic) => diagnostic.code === "module-unresolved",
      ),
    ).toBe(false);
  });

  it("reports source nested beyond the parser's stack instead of failing the analysis", async () => {
    const depth = 200_000;
    const root = await temporaryRepository({
      "src/ok.ts": "export const ok = 1;",
      "src/deep.ts": `export const deep = ${"[".repeat(depth)}${"]".repeat(depth)};`,
    });
    const graph = await analyzeRepository(root);
    expect(
      graph.nodes.some(
        (node) => node.kind === "module" && node.path === "src/ok.ts",
      ),
    ).toBe(true);
    expect(
      graph.diagnostics.find(
        (diagnostic) => diagnostic.code === "source-too-complex",
      )?.path,
    ).toBe("src/deep.ts");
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
