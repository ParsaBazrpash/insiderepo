import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { analyzeRepository } from "@insiderepo/analyzer";
import { exploreStaticCallPaths, inspectChangeImpact } from "@insiderepo/graph";
import { compareRepositoryRevisions } from "./compare-revisions";

const exec = promisify(execFile);

describe("revision comparison", () => {
  it("diffs two Git commits from archived trees without executing them", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "insiderepo-compare-"));
    try {
      await git(root, ["init", "-b", "main"]);
      await writeFile(
        path.join(root, "a.ts"),
        "export function alpha(): number {\n  return 1;\n}\n",
      );
      await git(root, ["add", "a.ts"]);
      await commit(root, "base");
      await writeFile(
        path.join(root, "a.ts"),
        'import { beta } from "./b";\nexport function alpha(): number {\n  return beta();\n}\n',
      );
      await writeFile(
        path.join(root, "b.ts"),
        'import { alpha } from "./a";\nexport function beta(): number {\n  return alpha();\n}\n',
      );
      await git(root, ["add", "a.ts", "b.ts"]);
      await commit(root, "head");
      const comparison = await compareRepositoryRevisions(
        root,
        "HEAD~1",
        "HEAD",
      );
      expect(comparison.addedFiles.map((file) => file.path)).toContain("b.ts");
      expect(
        comparison.addedSymbols.some((symbol) => symbol.name === "beta"),
      ).toBe(true);
      expect(
        comparison.removedSymbols.some((symbol) => symbol.name === "alpha"),
      ).toBe(false);
      expect(
        comparison.changedDependencies.some(
          (change) => change.addedTargets.length > 0,
        ),
      ).toBe(true);
      expect(comparison.introducedCycles.length).toBeGreaterThan(0);
      expect(comparison.baseCommit).toMatch(/^[0-9a-f]{40}$/);
      expect(comparison.headCommit).toMatch(/^[0-9a-f]{40}$/);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

describe("fixture intelligence", () => {
  it("explores real call paths and related tests from the call-paths fixture", async () => {
    const root = path.resolve(
      import.meta.dirname,
      "../../../tests/fixtures/call-paths",
    );
    const graph = await analyzeRepository(root, {
      generatedAt: "2026-01-01T00:00:00.000Z",
    });
    const start = graph.nodes.find(
      (node) => node.kind === "function" && node.name === "start",
    );
    const lib = graph.nodes.find(
      (node) => node.kind === "module" && node.path === "src/lib.ts",
    );
    expect(start?.id).toBeTruthy();
    expect(lib?.id).toBeTruthy();
    const paths = exploreStaticCallPaths(graph, start?.id ?? "");
    expect(
      paths.paths.some((item) =>
        item.steps.some(
          (step) =>
            graph.nodes.find((node) => node.id === step.to)?.name === "helper",
        ),
      ),
    ).toBe(true);
    expect(paths.unresolved.some((step) => step.callee === "missing")).toBe(
      true,
    );
    expect(paths.unsupported.length).toBeGreaterThan(0);
    expect(paths.limitation).toMatch(/not observed runtime traces/);
    const impact = inspectChangeImpact(graph, start?.id ?? "");
    expect(
      impact.relatedTests.some((test) => test.path?.endsWith("index.test.ts")),
    ).toBe(true);
    const libImpact = inspectChangeImpact(graph, lib?.id ?? "");
    expect(
      libImpact.relatedTests.some(
        (test) =>
          test.match === "filename-convention" &&
          test.path === "src/lib.test.ts",
      ),
    ).toBe(true);
  });
});

async function git(cwd: string, args: readonly string[]) {
  await exec("git", ["-C", cwd, ...args]);
}

async function commit(cwd: string, message: string) {
  await exec("git", [
    "-C",
    cwd,
    "-c",
    "user.email=test@example.com",
    "-c",
    "user.name=InsideRepo Test",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-m",
    message,
  ]);
}
