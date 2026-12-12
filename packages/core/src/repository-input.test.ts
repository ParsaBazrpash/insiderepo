import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import * as tar from "tar";
import { afterEach, describe, expect, it } from "vitest";
import {
  parseGitHubUrl,
  RepositoryInputError,
  resolveRepositoryInput,
  validateGitRevision,
} from "./repository-input";

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe("repository input", () => {
  it("accepts canonical public GitHub URLs only", () => {
    expect(parseGitHubUrl("https://github.com/openai/example")).toEqual({
      owner: "openai",
      repository: "example",
    });
    expect(parseGitHubUrl("https://github.com/openai/example.git")).toEqual({
      owner: "openai",
      repository: "example",
    });
    expect(parseGitHubUrl("http://github.com/openai/example")).toBeUndefined();
    expect(
      parseGitHubUrl("https://github.com/openai/example/tree/main"),
    ).toBeUndefined();
    expect(
      parseGitHubUrl("https://github.com.evil.test/openai/example"),
    ).toBeUndefined();
    expect(
      parseGitHubUrl("https://github.com/openai/example?q=1"),
    ).toBeUndefined();
  });

  it("validates revisions without passing them to a shell", () => {
    expect(validateGitRevision("feature/safe-branch")).toBe(
      "feature/safe-branch",
    );
    expect(validateGitRevision("a1b2c3d")).toBe("a1b2c3d");
    expect(() => validateGitRevision("--upload-pack=bad")).toThrow(
      RepositoryInputError,
    );
    expect(() => validateGitRevision("main; touch bad")).toThrow(
      RepositoryInputError,
    );
    expect(() => validateGitRevision("refs/../secret")).toThrow(
      RepositoryInputError,
    );
  });

  it("rejects missing paths and revisions on local repositories", async () => {
    await expect(
      resolveRepositoryInput(
        path.join(os.tmpdir(), "not-an-insiderepo-fixture"),
      ),
    ).rejects.toMatchObject({ code: "invalid-path", status: 404 });
    await expect(
      resolveRepositoryInput(os.tmpdir(), { revision: "main" }),
    ).rejects.toMatchObject({ code: "invalid-revision" });
  });

  it("downloads a bounded archive, reports metadata, and cleans up", async () => {
    const archive = await createArchive();
    const progress: string[] = [];
    const fetchMock: typeof fetch = () =>
      Promise.resolve(
        new Response(Uint8Array.from(archive), {
          status: 200,
          headers: { "content-length": String(archive.byteLength) },
        }),
      );
    const repository = await resolveRepositoryInput(
      "https://github.com/example/project",
      {
        revision: "release/v1",
        fetch: fetchMock,
        onProgress: (event) => progress.push(event.phase),
      },
    );
    expect(repository.source).toBe("github");
    expect(repository.github).toMatchObject({
      owner: "example",
      repository: "project",
      revision: "release/v1",
    });
    await expect(
      access(path.join(repository.root, "package.json")),
    ).resolves.toBeUndefined();
    expect(progress).toContain("downloading");
    expect(progress).toContain("extracting");
    await repository.cleanup?.();
    await expect(access(repository.root)).rejects.toThrow();
  });

  it("enforces declared download limits", async () => {
    const fetchMock: typeof fetch = () =>
      Promise.resolve(
        new Response("small", {
          status: 200,
          headers: { "content-length": "1000" },
        }),
      );
    await expect(
      resolveRepositoryInput("https://github.com/example/project", {
        fetch: fetchMock,
        limits: { maxArchiveBytes: 100 },
      }),
    ).rejects.toMatchObject({ code: "size-limit", status: 413 });
  });

  it("times out a stalled GitHub request", async () => {
    const fetchMock: typeof fetch = async (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        signal?.addEventListener(
          "abort",
          () =>
            reject(
              signal.reason instanceof Error
                ? signal.reason
                : new Error("Request aborted"),
            ),
          { once: true },
        );
      });
    await expect(
      resolveRepositoryInput("https://github.com/example/project", {
        fetch: fetchMock,
        timeoutMs: 10,
      }),
    ).rejects.toMatchObject({ code: "timeout", status: 504 });
  });
});

async function createArchive(): Promise<Buffer> {
  const directory = await mkdtemp(
    path.join(os.tmpdir(), "insiderepo-archive-fixture-"),
  );
  temporaryDirectories.push(directory);
  const repository = path.join(directory, "project-main");
  const archivePath = path.join(directory, "project.tar.gz");
  await mkdir(repository);
  await writeFile(
    path.join(repository, "package.json"),
    '{"name":"archive-fixture"}\n',
    "utf8",
  );
  await tar.c({ cwd: directory, file: archivePath, gzip: true }, [
    "project-main",
  ]);
  return readFile(archivePath);
}
