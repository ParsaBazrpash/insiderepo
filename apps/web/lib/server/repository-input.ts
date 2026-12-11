import { access, mkdir, mkdtemp, open, realpath, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import * as tar from "tar";

const MAX_ARCHIVE_BYTES = 30 * 1024 * 1024;
const MAX_EXTRACTED_BYTES = 150 * 1024 * 1024;
const MAX_ARCHIVE_ENTRIES = 25_000;

export type ResolvedRepository = {
  root: string;
  displayName: string;
  source: "demo" | "local" | "github";
  cleanup?: () => Promise<void>;
};

export class RepositoryInputError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "RepositoryInputError";
  }
}

export async function resolveRepositoryInput(input: {
  repository?: string;
  demo?: boolean;
}): Promise<ResolvedRepository> {
  if (input.demo) {
    const workspace = await findWorkspaceRoot(process.cwd());
    const root = await realpath(
      path.join(workspace, "tests/fixtures/demo-showcase"),
    );
    return {
      root,
      displayName: "InsideRepo showcase · bundled demo",
      source: "demo",
    };
  }

  const repository = input.repository?.trim();
  if (!repository)
    throw new RepositoryInputError(
      "Enter an absolute local path or a public GitHub repository URL.",
    );
  const github = parseGitHubUrl(repository);
  if (github) return downloadGitHubRepository(github.owner, github.repository);

  if (/^https?:\/\//i.test(repository))
    throw new RepositoryInputError(
      "Only public github.com repository URLs are supported.",
    );
  try {
    const root = await realpath(path.resolve(repository));
    return { root, displayName: root, source: "local" };
  } catch {
    throw new RepositoryInputError(
      "The local repository path does not exist or is not readable.",
      404,
    );
  }
}

async function downloadGitHubRepository(
  owner: string,
  repository: string,
): Promise<ResolvedRepository> {
  const temporaryRoot = await mkdtemp(
    path.join(os.tmpdir(), "insiderepo-github-"),
  );
  const archivePath = path.join(temporaryRoot, "repository.tar.gz");
  const extractedPath = path.join(temporaryRoot, "source");
  const cleanup = () => rm(temporaryRoot, { recursive: true, force: true });
  try {
    const response = await fetch(
      `https://codeload.github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/tar.gz/HEAD`,
      {
        headers: { "User-Agent": "InsideRepo-local-analyzer" },
        redirect: "follow",
        signal: AbortSignal.timeout(30_000),
      },
    );
    if (!response.ok || !response.body)
      throw new RepositoryInputError(
        response.status === 404
          ? "GitHub repository not found or not public."
          : `GitHub download failed with status ${response.status}.`,
        response.status === 404 ? 404 : 502,
      );
    const declaredLength = Number(response.headers.get("content-length") ?? 0);
    if (declaredLength > MAX_ARCHIVE_BYTES)
      throw new RepositoryInputError(
        "The repository archive exceeds the 30 MB download limit.",
        413,
      );

    const archive = await open(archivePath, "w");
    let received = 0;
    try {
      const reader = response.body.getReader();
      while (true) {
        const result = await reader.read();
        if (result.done) break;
        received += result.value.byteLength;
        if (received > MAX_ARCHIVE_BYTES)
          throw new RepositoryInputError(
            "The repository archive exceeds the 30 MB download limit.",
            413,
          );
        await archive.write(result.value);
      }
    } finally {
      await archive.close();
    }

    await access(archivePath);
    await mkdir(extractedPath);
    let entries = 0;
    let extractedBytes = 0;
    await tar.x({
      file: archivePath,
      cwd: extractedPath,
      strip: 1,
      preservePaths: false,
      maxDepth: 80,
      filter: (entryPath, entry) => {
        entries += 1;
        extractedBytes += entry.size;
        const entryType = "type" in entry ? entry.type : undefined;
        if (
          entries > MAX_ARCHIVE_ENTRIES ||
          extractedBytes > MAX_EXTRACTED_BYTES
        )
          throw new RepositoryInputError(
            "The extracted repository exceeds safe analysis limits.",
            413,
          );
        if (
          entryType === "SymbolicLink" ||
          entryType === "Link" ||
          entryPath.split("/").includes("..")
        )
          return false;
        return true;
      },
    });
    await rm(archivePath, { force: true });
    return {
      root: extractedPath,
      displayName: `github.com/${owner}/${repository}`,
      source: "github",
      cleanup,
    };
  } catch (error) {
    await cleanup();
    if (error instanceof RepositoryInputError) throw error;
    throw new RepositoryInputError(
      error instanceof Error
        ? `Could not import the GitHub repository: ${error.message}`
        : "Could not import the GitHub repository.",
      502,
    );
  }
}

function parseGitHubUrl(
  value: string,
): { owner: string; repository: string } | undefined {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" || url.hostname !== "github.com")
    return undefined;
  const [owner, rawRepository, ...rest] = url.pathname
    .split("/")
    .filter(Boolean);
  if (!owner || !rawRepository || rest.length > 0) return undefined;
  const repository = rawRepository.replace(/\.git$/, "");
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repository))
    return undefined;
  return { owner, repository };
}

async function findWorkspaceRoot(start: string): Promise<string> {
  let current = path.resolve(start);
  while (true) {
    try {
      await access(path.join(current, "pnpm-workspace.yaml"));
      return current;
    } catch {
      const parent = path.dirname(current);
      if (parent === current)
        throw new RepositoryInputError(
          "The bundled demo repository is unavailable in this installation.",
          500,
        );
      current = parent;
    }
  }
}
