import { execFile } from "node:child_process";
import {
  access,
  mkdir,
  mkdtemp,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { analyzeRepository } from "@insiderepo/analyzer";
import { exploreStaticCallPaths, inspectChangeImpact } from "@insiderepo/graph";
import {
  compareRepositoryRevisions,
  parseTreeListing,
} from "./compare-revisions";

const exec = promisify(execFile);

describe("revision comparison", () => {
  it("diffs two Git commits from extracted trees without executing them", async () => {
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

  it("never runs filter drivers configured by the analyzed repository", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "insiderepo-compare-"));
    const marker = path.join(root, "filter-ran");
    try {
      await git(root, ["init", "-b", "main"]);
      await writeFile(path.join(root, ".gitattributes"), "*.ts filter=evil\n");
      await writeFile(path.join(root, "a.ts"), "export const a = 1;\n");
      await git(root, ["add", ".gitattributes", "a.ts"]);
      await commit(root, "base");
      await writeFile(path.join(root, "b.ts"), "export const b = 2;\n");
      await symlink("a.ts", path.join(root, "link.ts"));
      await git(root, ["add", "b.ts", "link.ts"]);
      await commit(root, "head");
      const command = `node -e "require('fs').writeFileSync(process.argv[1], '')" ${JSON.stringify(marker)}`;
      await git(root, ["config", "filter.evil.smudge", `${command}; cat`]);
      await git(root, ["config", "filter.evil.clean", `${command}; cat`]);
      await git(root, ["config", "core.fsmonitor", command]);

      const comparison = await compareRepositoryRevisions(
        root,
        "HEAD~1",
        "HEAD",
      );
      expect(comparison.addedFiles.map((file) => file.path)).toEqual(["b.ts"]);
      await expect(access(marker)).rejects.toThrow();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("compares only the selected subdirectory of a repository", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "insiderepo-compare-"));
    try {
      await git(root, ["init", "-b", "main"]);
      await mkdir(path.join(root, "app"));
      await writeFile(path.join(root, "outside.ts"), "export const o = 1;\n");
      await writeFile(path.join(root, "app/a.ts"), "export const a = 1;\n");
      await git(root, ["add", "."]);
      await commit(root, "base");
      await writeFile(path.join(root, "outside2.ts"), "export const p = 1;\n");
      await writeFile(path.join(root, "app/b.ts"), "export const b = 1;\n");
      await git(root, ["add", "."]);
      await commit(root, "head");
      const comparison = await compareRepositoryRevisions(
        path.join(root, "app"),
        "HEAD~1",
        "HEAD",
      );
      expect(comparison.addedFiles.map((file) => file.path)).toEqual(["b.ts"]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

describe("tree listing parser", () => {
  it("keeps regular files and drops links, submodules, and unsafe paths", () => {
    const oid = "a".repeat(40);
    const listing = [
      `100644 blob ${oid}      12\tsrc/a.ts`,
      `100755 blob ${oid}       3\tbin/run.js`,
      `120000 blob ${oid}       4\tlink.ts`,
      `160000 commit ${oid}       -\tvendor/sub`,
      `100644 blob ${oid}       1\t../escape.ts`,
      `100644 blob ${oid}       1\tsrc/.git/config`,
      `100644 blob ${oid}       1\t/absolute.ts`,
      `100644 blob ${oid}       1\tC:/windows.ts`,
      `100644 blob ${oid}       1\tsrc\\windows.ts`,
    ].join("\0");
    expect(parseTreeListing(listing).map((entry) => entry.path)).toEqual([
      "src/a.ts",
      "bin/run.js",
    ]);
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
