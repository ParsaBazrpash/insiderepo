import {
  access,
  mkdir,
  mkdtemp,
  open,
  opendir,
  realpath,
  rm,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import * as tar from "tar";

export const DEFAULT_IMPORT_LIMITS = {
  maxArchiveBytes: 30 * 1024 * 1024,
  maxExtractedBytes: 150 * 1024 * 1024,
  maxEntries: 25_000,
  maxDepth: 80,
  timeoutMs: 30_000,
} as const;

export type RepositoryImportProgress = {
  phase: "validating" | "downloading" | "extracting" | "complete";
  completed: number;
  total?: number;
};

export type GitHubRepositoryMetadata = {
  owner: string;
  repository: string;
  revision: string;
  url: string;
};

export type ResolvedRepository = {
  root: string;
  displayName: string;
  source: "demo" | "local" | "github";
  github?: GitHubRepositoryMetadata;
  cleanup?: () => Promise<void>;
};

export type RepositoryImportOptions = {
  revision?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  limits?: Partial<
    Pick<
      typeof DEFAULT_IMPORT_LIMITS,
      "maxArchiveBytes" | "maxExtractedBytes" | "maxEntries" | "maxDepth"
    >
  >;
  onProgress?: (progress: RepositoryImportProgress) => void;
  fetch?: typeof globalThis.fetch;
  temporaryDirectory?: string;
};

export class RepositoryInputError extends Error {
  constructor(
    message: string,
    readonly code:
      | "invalid-input"
      | "invalid-path"
      | "invalid-url"
      | "invalid-revision"
      | "not-found"
      | "unavailable"
      | "size-limit"
      | "timeout"
      | "canceled"
      | "unsafe-archive",
    readonly status = 400,
  ) {
    super(message);
    this.name = "RepositoryInputError";
  }
}

export async function resolveRepositoryInput(
  repositoryInput: string,
  options: RepositoryImportOptions = {},
): Promise<ResolvedRepository> {
  const repository = repositoryInput.trim();
  if (!repository)
    throw new RepositoryInputError(
      "Enter a local directory or a public GitHub repository URL.",
      "invalid-input",
    );
  options.onProgress?.({ phase: "validating", completed: 0, total: 1 });
  throwIfAborted(options.signal);

  if (/^https?:\/\//i.test(repository)) {
    const github = parseGitHubUrl(repository);
    if (!github)
      throw new RepositoryInputError(
        "Only canonical https://github.com/owner/repository URLs are supported.",
        "invalid-url",
      );
    return downloadGitHubRepository(github, options);
  }
  if (options.revision)
    throw new RepositoryInputError(
      "--ref can only be used with a GitHub repository URL.",
      "invalid-revision",
    );

  let root: string;
  try {
    root = await realpath(path.resolve(repository));
    const directory = await opendir(root);
    await directory.close();
  } catch {
    throw new RepositoryInputError(
      "The local repository path does not exist, is not a readable directory, or is unavailable.",
      "invalid-path",
      404,
    );
  }
  options.onProgress?.({ phase: "complete", completed: 1, total: 1 });
  return { root, displayName: root, source: "local" };
}

export function parseGitHubUrl(
  value: string,
): { owner: string; repository: string } | undefined {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  if (
    url.protocol !== "https:" ||
    url.hostname !== "github.com" ||
    url.username ||
    url.password ||
    url.port ||
    url.search ||
    url.hash
  )
    return undefined;
  const segments = url.pathname.split("/").filter(Boolean);
  if (segments.length !== 2) return undefined;
  const owner = segments[0];
  const repository = segments[1]?.replace(/\.git$/, "");
  if (
    !owner ||
    !repository ||
    !/^[A-Za-z0-9_.-]+$/.test(owner) ||
    !/^[A-Za-z0-9_.-]+$/.test(repository) ||
    owner === "." ||
    owner === ".." ||
    repository === "." ||
    repository === ".."
  )
    return undefined;
  return { owner, repository };
}

export function validateGitRevision(value: string): string {
  const revision = value.trim();
  if (
    !revision ||
    revision.length > 200 ||
    revision.startsWith("-") ||
    revision.startsWith("/") ||
    revision.endsWith("/") ||
    revision.includes("..") ||
    revision.includes("@{") ||
    revision.includes("\\") ||
    hasUnsafeGitRefCharacter(revision)
  )
    throw new RepositoryInputError(
      "The GitHub branch or revision is not a safe Git reference.",
      "invalid-revision",
    );
  return revision;
}

function hasUnsafeGitRefCharacter(value: string): boolean {
  for (const character of value) {
    const codePoint = character.codePointAt(0);
    if (
      codePoint === undefined ||
      codePoint <= 32 ||
      codePoint === 127 ||
      "~^:?*[".includes(character) ||
      character === "]"
    )
      return true;
  }
  return false;
}

async function downloadGitHubRepository(
  github: { owner: string; repository: string },
  options: RepositoryImportOptions,
): Promise<ResolvedRepository> {
  const revision = options.revision
    ? validateGitRevision(options.revision)
    : "HEAD";
  const limits = { ...DEFAULT_IMPORT_LIMITS, ...options.limits };
  const timeoutMs = options.timeoutMs ?? DEFAULT_IMPORT_LIMITS.timeoutMs;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0)
    throw new RepositoryInputError(
      "The import timeout must be a positive number of milliseconds.",
      "invalid-input",
    );
  const temporaryRoot = await mkdtemp(
    path.join(options.temporaryDirectory ?? os.tmpdir(), "insiderepo-github-"),
  );
  const archivePath = path.join(temporaryRoot, "repository.tar.gz");
  const extractedPath = path.join(temporaryRoot, "source");
  const cleanup = () => rm(temporaryRoot, { recursive: true, force: true });
  const timeoutController = new AbortController();
  const timeout = setTimeout(
    () =>
      timeoutController.abort(
        new DOMException("Import timed out", "TimeoutError"),
      ),
    timeoutMs,
  );
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeoutController.signal])
    : timeoutController.signal;

  try {
    const encodedRevision = revision
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");
    const archiveUrl = `https://codeload.github.com/${encodeURIComponent(github.owner)}/${encodeURIComponent(github.repository)}/tar.gz/${encodedRevision}`;
    const response = await (options.fetch ?? globalThis.fetch)(archiveUrl, {
      headers: { "User-Agent": "InsideRepo-local-analyzer" },
      redirect: "error",
      signal,
    });
    if (!response.ok || !response.body)
      throw new RepositoryInputError(
        response.status === 404
          ? "GitHub repository or revision not found, or the repository is not public."
          : `GitHub download failed with status ${response.status}.`,
        response.status === 404 ? "not-found" : "unavailable",
        response.status === 404 ? 404 : 502,
      );
    const responseUrl = new URL(response.url || archiveUrl);
    if (
      responseUrl.protocol !== "https:" ||
      responseUrl.hostname !== "codeload.github.com"
    )
      throw new RepositoryInputError(
        "GitHub archive response came from an unexpected host.",
        "unsafe-archive",
      );
    const declaredLength = parseContentLength(
      response.headers.get("content-length"),
    );
    if (declaredLength !== undefined && declaredLength > limits.maxArchiveBytes)
      throw sizeLimit(
        `The repository archive exceeds the ${formatMegabytes(limits.maxArchiveBytes)} download limit.`,
      );

    options.onProgress?.({
      phase: "downloading",
      completed: 0,
      ...(declaredLength === undefined ? {} : { total: declaredLength }),
    });
    const archive = await open(archivePath, "wx");
    let received = 0;
    try {
      const reader = response.body.getReader();
      while (true) {
        throwIfAborted(signal);
        const result = await reader.read();
        if (result.done) break;
        received += result.value.byteLength;
        if (received > limits.maxArchiveBytes)
          throw sizeLimit(
            `The repository archive exceeds the ${formatMegabytes(limits.maxArchiveBytes)} download limit.`,
          );
        await archive.write(result.value);
        options.onProgress?.({
          phase: "downloading",
          completed: received,
          ...(declaredLength === undefined ? {} : { total: declaredLength }),
        });
      }
    } finally {
      await archive.close();
    }

    await access(archivePath);
    await mkdir(extractedPath);
    options.onProgress?.({ phase: "extracting", completed: 0 });
    let entries = 0;
    let extractedBytes = 0;
    await tar.x({
      file: archivePath,
      cwd: extractedPath,
      strip: 1,
      preservePaths: false,
      maxDepth: limits.maxDepth,
      filter: (entryPath, entry) => {
        throwIfAborted(signal);
        entries += 1;
        extractedBytes += entry.size;
        if (entries > limits.maxEntries)
          throw sizeLimit(
            `The repository archive exceeds the ${limits.maxEntries.toLocaleString()} entry limit.`,
          );
        if (extractedBytes > limits.maxExtractedBytes)
          throw sizeLimit(
            `The extracted repository exceeds the ${formatMegabytes(limits.maxExtractedBytes)} limit.`,
          );
        const entryType = "type" in entry ? entry.type : undefined;
        if (!isSafeArchiveEntry(entryPath, entryType)) return false;
        options.onProgress?.({
          phase: "extracting",
          completed: entries,
          total: limits.maxEntries,
        });
        return true;
      },
    });
    throwIfAborted(signal);
    await rm(archivePath, { force: true });
    options.onProgress?.({ phase: "complete", completed: 1, total: 1 });
    return {
      root: extractedPath,
      displayName: `github.com/${github.owner}/${github.repository}@${revision}`,
      source: "github",
      github: {
        ...github,
        revision,
        url: `https://github.com/${github.owner}/${github.repository}`,
      },
      cleanup,
    };
  } catch (error) {
    await cleanup();
    if (error instanceof RepositoryInputError) throw error;
    if (signal.aborted) {
      const timedOut =
        timeoutController.signal.aborted && !options.signal?.aborted;
      throw new RepositoryInputError(
        timedOut
          ? "GitHub repository import timed out."
          : "GitHub repository import was canceled.",
        timedOut ? "timeout" : "canceled",
        timedOut ? 504 : 499,
      );
    }
    throw new RepositoryInputError(
      error instanceof Error
        ? `Could not import the GitHub repository: ${error.message}`
        : "Could not import the GitHub repository.",
      "unavailable",
      502,
    );
  } finally {
    clearTimeout(timeout);
  }
}

function isSafeArchiveEntry(
  entryPath: string,
  type: string | undefined,
): boolean {
  const normalized = entryPath.replaceAll("\\", "/");
  if (
    normalized.startsWith("/") ||
    /^[A-Za-z]:\//.test(normalized) ||
    normalized.split("/").some((segment) => segment === "..")
  )
    throw new RepositoryInputError(
      "The GitHub archive contains an unsafe path.",
      "unsafe-archive",
      422,
    );
  return (
    type === "File" ||
    type === "OldFile" ||
    type === "Directory" ||
    type === "ExtendedHeader" ||
    type === "GlobalExtendedHeader"
  );
}

function parseContentLength(value: string | null): number | undefined {
  if (value === null) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : undefined;
}

function sizeLimit(message: string) {
  return new RepositoryInputError(message, "size-limit", 413);
}

function formatMegabytes(bytes: number) {
  return `${Math.floor(bytes / (1024 * 1024))} MB`;
}

function throwIfAborted(signal?: AbortSignal) {
  if (!signal?.aborted) return;
  throw signal.reason instanceof Error
    ? signal.reason
    : new DOMException("Operation canceled", "AbortError");
}
