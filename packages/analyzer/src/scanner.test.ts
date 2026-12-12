import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { prefixIgnorePattern, scanRepository } from "./scanner";

const temporaryDirectories: string[] = [];
const fixture = (name: string) =>
  path.resolve(import.meta.dirname, "../../../tests/fixtures", name);

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe("scanRepository", () => {
  it("discovers source recursively and applies nested gitignore rules", async () => {
    const inventory = await scanRepository(fixture("simple-typescript"));
    const paths = inventory.files.map((file) => file.path);
    expect(paths).toContain("src/index.ts");
    expect(paths).toContain("src/services/greeter.ts");
    expect(paths).not.toContain("ignored.ts");
    expect(paths).not.toContain("generated/output.ts");
  });

  it("applies file-size limits without loading oversized files", async () => {
    const inventory = await scanRepository(fixture("simple-typescript"), {
      limits: { maxFileBytes: 20 },
    });
    expect(
      inventory.diagnostics.some(
        (diagnostic) => diagnostic.code === "file-size-limit",
      ),
    ).toBe(true);
    expect(inventory.files.every((file) => file.size <= 20)).toBe(true);
  });

  it("supports caller-provided exclusions", async () => {
    const inventory = await scanRepository(fixture("simple-typescript"), {
      exclusions: ["src/services/"],
    });
    expect(
      inventory.files.some((file) => file.path.startsWith("src/services/")),
    ).toBe(false);
  });

  it("excludes sensitive, binary, dependency, and build artifacts by default", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "insiderepo-filter-"));
    temporaryDirectories.push(directory);
    await mkdir(path.join(directory, "dist"));
    await mkdir(path.join(directory, "generated"));
    await mkdir(path.join(directory, "node_modules"));
    await Promise.all([
      writeFile(path.join(directory, "index.ts"), "export const safe = true;"),
      writeFile(path.join(directory, ".env"), "TOKEN=secret"),
      writeFile(path.join(directory, "credentials.json"), '{"secret":true}'),
      writeFile(path.join(directory, "asset.bin"), Buffer.from([0, 1, 2, 3])),
      writeFile(path.join(directory, "dist", "output.js"), "export {}"),
      writeFile(path.join(directory, "generated", "client.ts"), "export {}"),
      writeFile(
        path.join(directory, "node_modules", "package.js"),
        "export {}",
      ),
    ]);
    const inventory = await scanRepository(directory);
    expect(inventory.files.map((file) => file.path)).toEqual(["index.ts"]);
  });

  it("stops when the configured repository byte limit is exceeded", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "insiderepo-limit-"));
    temporaryDirectories.push(directory);
    await writeFile(path.join(directory, "a.ts"), "export const a = 12345;");
    await writeFile(path.join(directory, "b.ts"), "export const b = 12345;");
    await expect(
      scanRepository(directory, { limits: { maxRepositoryBytes: 30 } }),
    ).rejects.toMatchObject({ code: "repository-size-limit" });
  });

  it("skips symbolic links by default and never follows links outside the root", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "insiderepo-scanner-"));
    temporaryDirectories.push(directory);
    const outside = path.join(tmpdir(), `insiderepo-outside-${process.pid}.ts`);
    await writeFile(outside, "export const secret = true;", "utf8");
    try {
      await symlink(outside, path.join(directory, "outside.ts"));
      const inventory = await scanRepository(directory, {
        followSymbolicLinks: true,
      });
      expect(inventory.files).toHaveLength(0);
      expect(
        inventory.diagnostics.some(
          (diagnostic) => diagnostic.code === "symbolic-link-outside-root",
        ),
      ).toBe(true);
    } finally {
      await rm(outside, { force: true });
    }
  });

  it.skipIf(process.platform === "win32")(
    "ignores .gitignore files that are symbolic links or FIFOs instead of blocking",
    async () => {
      const directory = await mkdtemp(path.join(tmpdir(), "insiderepo-gi-"));
      temporaryDirectories.push(directory);
      await mkdir(path.join(directory, "linked"));
      await mkdir(path.join(directory, "fifo"));
      await writeFile(path.join(directory, "linked", "a.ts"), "export {}");
      await writeFile(path.join(directory, "fifo", "b.ts"), "export {}");
      await writeFile(path.join(directory, "rules"), "*.ts\n");
      await symlink(
        path.join(directory, "rules"),
        path.join(directory, "linked", ".gitignore"),
      );
      execFileSync("mkfifo", [path.join(directory, "fifo", ".gitignore")]);

      const inventory = await scanRepository(directory);
      expect(inventory.files.map((file) => file.path)).toEqual([
        "fifo/b.ts",
        "linked/a.ts",
        "rules",
      ]);
      expect(
        inventory.diagnostics
          .filter((diagnostic) => diagnostic.code === "gitignore-unreadable")
          .map((diagnostic) => diagnostic.path),
      ).toEqual(["fifo/.gitignore", "linked/.gitignore"]);
    },
  );

  it.skipIf(process.platform === "win32")(
    "skips followed symbolic links whose target is not a regular file",
    async () => {
      const directory = await mkdtemp(path.join(tmpdir(), "insiderepo-fifo-"));
      temporaryDirectories.push(directory);
      execFileSync("mkfifo", [path.join(directory, "pipe")]);
      await symlink(
        path.join(directory, "pipe"),
        path.join(directory, "pipe.ts"),
      );
      const inventory = await scanRepository(directory, {
        followSymbolicLinks: true,
      });
      expect(inventory.files).toHaveLength(0);
    },
  );

  it("stops when the directory limit is exceeded", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "insiderepo-dirs-"));
    temporaryDirectories.push(directory);
    await mkdir(path.join(directory, "a", "b", "c"), { recursive: true });
    await expect(
      scanRepository(directory, { limits: { maxDirectories: 3 } }),
    ).rejects.toMatchObject({ code: "directory-count-limit" });
    await expect(
      scanRepository(directory, { limits: { maxDirectories: 4 } }),
    ).resolves.toMatchObject({ directories: [".", "a", "a/b", "a/b/c"] });
  });

  it("treats a nested trailing-slash pattern as unanchored", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "insiderepo-slash-"));
    temporaryDirectories.push(directory);
    await mkdir(path.join(directory, "pkg", "src", "cache"), {
      recursive: true,
    });
    await writeFile(path.join(directory, "pkg", ".gitignore"), "cache/\n");
    await writeFile(path.join(directory, "pkg", "src", "keep.ts"), "export {}");
    await writeFile(
      path.join(directory, "pkg", "src", "cache", "drop.ts"),
      "export {}",
    );
    const inventory = await scanRepository(directory);
    expect(inventory.files.map((file) => file.path)).toEqual([
      "pkg/src/keep.ts",
    ]);
    expect(prefixIgnorePattern("cache/", "pkg")).toBe("pkg/**/cache/");
    expect(prefixIgnorePattern("/cache/", "pkg")).toBe("pkg/cache/");
    expect(prefixIgnorePattern("src/cache/", "pkg")).toBe("pkg/src/cache/");
    expect(prefixIgnorePattern("!keep.ts", "pkg")).toBe("!pkg/**/keep.ts");
  });

  it("supports cancellation before filesystem traversal", async () => {
    const controller = new AbortController();
    controller.abort(new Error("stop"));
    await expect(
      scanRepository(fixture("simple-typescript"), {
        signal: controller.signal,
      }),
    ).rejects.toThrow("stop");
  });
});
