import { constants } from "node:fs";
import { open, opendir, realpath, stat } from "node:fs/promises";
import path from "node:path";
import ignore, { type Ignore } from "ignore";
import type { AnalysisDiagnostic } from "@insiderepo/shared";
import { detectSupportedLanguage } from "./language";
import { isWithinRoot, toPosixPath } from "./path-utils";
import { readRepositoryText, UnsafeFileError } from "./safe-read";
import type {
  InventoryFile,
  RepositoryInventory,
  ScanLimits,
  ScanOptions,
} from "./types";

export const DEFAULT_SCAN_LIMITS: ScanLimits = {
  maxFileBytes: 1_500_000,
  maxRepositoryBytes: 250_000_000,
  maxFiles: 50_000,
  maxDirectories: 50_000,
};

const MAX_GITIGNORE_BYTES = 256 * 1024;

const DEFAULT_EXCLUSIONS = [
  ".git/",
  ".hg/",
  ".svn/",
  ".next/",
  ".nuxt/",
  ".turbo/",
  ".cache/",
  ".parcel-cache/",
  "node_modules/",
  "bower_components/",
  "jspm_packages/",
  "coverage/",
  "dist/",
  "build/",
  "out/",
  "target/",
  "vendor/",
  "generated/",
  ".generated/",
  "*.generated.*",
  "*.min.js",
  "*.map",
  ".env",
  ".env.*",
  "*.pem",
  "*.key",
  "*.p12",
  "*.pfx",
  "id_rsa",
  "id_ed25519",
  "credentials.json",
  "secrets.*",
];

export async function scanRepository(
  rootInput: string,
  options: ScanOptions = {},
): Promise<RepositoryInventory> {
  const root = await realpath(rootInput);
  const rootStats = await stat(root);
  if (!rootStats.isDirectory())
    throw new Error(`Repository root is not a directory: ${rootInput}`);

  const limits = { ...DEFAULT_SCAN_LIMITS, ...options.limits };
  const matcher = ignore()
    .add(DEFAULT_EXCLUSIONS)
    .add(options.exclusions ?? []);
  const files: InventoryFile[] = [];
  const directories: string[] = [];
  const diagnostics: AnalysisDiagnostic[] = [];
  let totalBytes = 0;
  let skippedFiles = 0;
  let discovered = 0;

  await walk("");
  files.sort((a, b) => a.path.localeCompare(b.path));
  directories.sort();
  return { root, files, directories, totalBytes, skippedFiles, diagnostics };

  async function walk(relativeDirectory: string): Promise<void> {
    throwIfAborted(options.signal);
    const absoluteDirectory = path.join(root, relativeDirectory);
    if (directories.length >= limits.maxDirectories)
      throw new ScanLimitError(
        "directory-count-limit",
        `Repository exceeds the ${limits.maxDirectories.toLocaleString()} directory limit.`,
      );
    directories.push(toPosixPath(relativeDirectory) || ".");
    await addNestedGitignore(
      matcher,
      absoluteDirectory,
      relativeDirectory,
      diagnostics,
    );

    let directory;
    try {
      directory = await opendir(absoluteDirectory);
    } catch (error) {
      diagnostics.push({
        code: "directory-unreadable",
        severity: "warning",
        message: errorMessage(error),
        path: toPosixPath(relativeDirectory),
      });
      return;
    }

    const entries = [];
    for await (const entry of directory) entries.push(entry);
    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      throwIfAborted(options.signal);
      if (entry.name === ".gitignore") continue;
      if (
        !options.includeHidden &&
        entry.name.startsWith(".") &&
        entry.name !== ".github"
      ) {
        skippedFiles += entry.isFile() ? 1 : 0;
        continue;
      }
      const relative = toPosixPath(path.join(relativeDirectory, entry.name));
      const matchPath = entry.isDirectory() ? `${relative}/` : relative;
      if (matcher.ignores(matchPath)) {
        skippedFiles += entry.isFile() ? 1 : 0;
        continue;
      }

      let absolute = path.join(root, relative);
      if (entry.isSymbolicLink()) {
        skippedFiles += 1;
        if (!options.followSymbolicLinks) {
          diagnostics.push({
            code: "symbolic-link-skipped",
            severity: "info",
            message: "Symbolic link skipped by the default safety policy.",
            path: relative,
          });
          continue;
        }
        const target = await safeRealpath(absolute);
        if (!target || !isWithinRoot(root, target)) {
          diagnostics.push({
            code: "symbolic-link-outside-root",
            severity: "warning",
            message:
              "Symbolic link target is outside the repository root and was skipped.",
            path: relative,
          });
          continue;
        }
        const targetStats = await stat(target);
        if (targetStats.isDirectory()) {
          diagnostics.push({
            code: "symbolic-directory-skipped",
            severity: "info",
            message:
              "Symbolic directory traversal is disabled to prevent cycles.",
            path: relative,
          });
          continue;
        }
        if (!targetStats.isFile()) continue;
        skippedFiles -= 1;
        absolute = target;
      }

      if (entry.isDirectory()) {
        await walk(relative);
        continue;
      }
      if (!entry.isFile() && !entry.isSymbolicLink()) continue;
      discovered += 1;
      if (discovered > limits.maxFiles)
        throw new ScanLimitError(
          "file-count-limit",
          `Repository exceeds the ${limits.maxFiles.toLocaleString()} file limit.`,
        );

      let fileStats;
      try {
        fileStats = await stat(absolute);
      } catch (error) {
        skippedFiles += 1;
        diagnostics.push({
          code: "file-unreadable",
          severity: "warning",
          message: errorMessage(error),
          path: relative,
        });
        continue;
      }
      if (!fileStats.isFile()) {
        skippedFiles += 1;
        continue;
      }
      if (fileStats.size > limits.maxFileBytes) {
        skippedFiles += 1;
        diagnostics.push({
          code: "file-size-limit",
          severity: "warning",
          message: `File exceeds the ${limits.maxFileBytes.toLocaleString()} byte limit.`,
          path: relative,
        });
        continue;
      }
      if (totalBytes + fileStats.size > limits.maxRepositoryBytes)
        throw new ScanLimitError(
          "repository-size-limit",
          `Repository exceeds the ${limits.maxRepositoryBytes.toLocaleString()} analyzed-byte limit.`,
        );
      if (await isBinaryFile(absolute)) {
        skippedFiles += 1;
        diagnostics.push({
          code: "binary-file-skipped",
          severity: "info",
          message: "Binary file skipped.",
          path: relative,
        });
        continue;
      }

      totalBytes += fileStats.size;
      files.push({
        path: relative,
        absolutePath: absolute,
        size: fileStats.size,
        language: detectSupportedLanguage(relative),
      });
      options.onProgress?.({
        phase: "scanning",
        completed: files.length,
        currentPath: relative,
      });
    }
  }
}

export class ScanLimitError extends Error {
  constructor(
    readonly code:
      "file-count-limit" | "repository-size-limit" | "directory-count-limit",
    message: string,
  ) {
    super(message);
    this.name = "ScanLimitError";
  }
}

async function addNestedGitignore(
  matcher: Ignore,
  directory: string,
  relativeDirectory: string,
  diagnostics: AnalysisDiagnostic[],
) {
  const gitignorePath = path.join(directory, ".gitignore");
  let contents: string;
  try {
    contents = await readRepositoryText(gitignorePath, MAX_GITIGNORE_BYTES);
  } catch (error) {
    if (isMissing(error)) return;
    diagnostics.push({
      code: "gitignore-unreadable",
      severity: "warning",
      message:
        error instanceof UnsafeFileError || isSymbolicLinkLoop(error)
          ? "Ignored .gitignore that is not a regular file within the size limit."
          : errorMessage(error),
      path: toPosixPath(path.join(relativeDirectory, ".gitignore")),
    });
    return;
  }
  const base = toPosixPath(relativeDirectory);
  matcher.add(
    contents.split(/\r?\n/).map((line) => prefixIgnorePattern(line, base)),
  );
}

export function prefixIgnorePattern(line: string, base: string): string {
  if (!base || line.trim() === "" || line.startsWith("#")) return line;
  const negated = line.startsWith("!");
  const value = negated ? line.slice(1) : line;
  const anchored = value.startsWith("/") ? value.slice(1) : value;
  // A trailing slash only restricts a pattern to directories; per gitignore
  // rules, only a leading or middle slash anchors it to this directory.
  const prefixed = value.replace(/\/+$/, "").includes("/")
    ? `${base}/${anchored}`
    : `${base}/**/${anchored}`;
  return negated ? `!${prefixed}` : prefixed;
}

async function isBinaryFile(file: string): Promise<boolean> {
  const handle = await open(
    file,
    constants.O_RDONLY |
      (constants.O_NOFOLLOW ?? 0) |
      (constants.O_NONBLOCK ?? 0),
  );
  try {
    const buffer = Buffer.allocUnsafe(8192);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    for (let index = 0; index < bytesRead; index += 1)
      if (buffer[index] === 0) return true;
    return false;
  } finally {
    await handle.close();
  }
}

async function safeRealpath(file: string): Promise<string | undefined> {
  try {
    return await realpath(file);
  } catch {
    return undefined;
  }
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted)
    throw signal.reason instanceof Error
      ? signal.reason
      : new DOMException("Analysis canceled", "AbortError");
}

function isMissing(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}

function isSymbolicLinkLoop(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ELOOP"
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
