import { execFile } from "node:child_process";
import { mkdir, mkdtemp, realpath, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { analyzeRepository } from "@insiderepo/analyzer";
import {
  compareArchitectures,
  type ArchitectureComparison,
} from "@insiderepo/graph";
import * as tar from "tar";

const exec = promisify(execFile);
const MAX_ARCHIVE_BYTES = 150 * 1024 * 1024;
const MAX_ARCHIVE_ENTRIES = 25_000;

export class RevisionCompareError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "RevisionCompareError";
  }
}

export async function compareRepositoryRevisions(
  rootInput: string,
  baseRef: string,
  headRef: string,
  options: { signal?: AbortSignal } = {},
): Promise<ArchitectureComparison> {
  assertRef(baseRef);
  assertRef(headRef);
  const root = await realpath(rootInput);
  let inside: string;
  try {
    inside = await git(
      root,
      ["rev-parse", "--is-inside-work-tree"],
      options.signal,
    );
  } catch (error) {
    if (error instanceof RevisionCompareError && error.status !== 400)
      throw error;
    throw new RevisionCompareError(
      "Architecture comparison requires a local Git working tree. Downloaded snapshots do not include Git history.",
    );
  }
  if (inside !== "true")
    throw new RevisionCompareError(
      "Architecture comparison requires a local Git working tree. Downloaded snapshots do not include Git history.",
    );

  const baseCommit = await resolveCommit(root, baseRef, options.signal);
  const headCommit = await resolveCommit(root, headRef, options.signal);
  const baseSnapshot = await extractCommit(root, baseCommit, options.signal);
  const headSnapshot = await extractCommit(root, headCommit, options.signal);
  try {
    const baseGraph = await analyzeRepository(baseSnapshot.root, {
      signal: options.signal,
      generatedAt: "1970-01-01T00:00:00.000Z",
    });
    const headGraph = await analyzeRepository(headSnapshot.root, {
      signal: options.signal,
      generatedAt: "1970-01-01T00:00:00.000Z",
    });
    return compareArchitectures(baseGraph, headGraph, {
      baseLabel: baseRef,
      headLabel: headRef,
      baseCommit,
      headCommit,
    });
  } finally {
    await baseSnapshot.cleanup();
    await headSnapshot.cleanup();
  }
}

function hasControlCharacter(value: string): boolean {
  for (const character of value) {
    const code = character.charCodeAt(0);
    if (code <= 31 || code === 127) return true;
  }
  return false;
}

function assertRef(ref: string) {
  if (ref.length === 0 || ref.length > 200)
    throw new RevisionCompareError(
      "Enter a Git revision up to 200 characters.",
    );
  if (hasControlCharacter(ref) || ref.includes("..") || /[{}]/.test(ref))
    throw new RevisionCompareError(
      "That Git revision contains unsupported characters.",
    );
}

async function resolveCommit(
  root: string,
  ref: string,
  signal?: AbortSignal,
): Promise<string> {
  const sha = await git(
    root,
    ["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`],
    signal,
  );
  if (!/^[0-9a-f]{40}$/.test(sha))
    throw new RevisionCompareError(
      "Git did not return a commit id for that revision.",
    );
  return sha;
}

async function extractCommit(
  repo: string,
  sha: string,
  signal?: AbortSignal,
): Promise<{ root: string; cleanup: () => Promise<void> }> {
  const parent = await mkdtemp(path.join(os.tmpdir(), "insiderepo-rev-"));
  const archivePath = path.join(parent, "source.tar");
  const root = path.join(parent, "source");
  const cleanup = () => rm(parent, { recursive: true, force: true });
  try {
    await mkdir(root);
    await git(
      repo,
      ["archive", "--format=tar", "-o", archivePath, sha],
      signal,
    );
    const info = await stat(archivePath);
    if (info.size > MAX_ARCHIVE_BYTES)
      throw new RevisionCompareError(
        "Revision archive exceeds the 150 MB limit.",
        413,
      );
    let entries = 0;
    let extractedBytes = 0;
    await tar.x({
      file: archivePath,
      cwd: root,
      preservePaths: false,
      maxDepth: 80,
      filter: (entryPath, entry) => {
        entries += 1;
        extractedBytes += entry.size;
        const entryType = "type" in entry ? entry.type : undefined;
        if (entries > MAX_ARCHIVE_ENTRIES || extractedBytes > MAX_ARCHIVE_BYTES)
          throw new RevisionCompareError(
            "The extracted revision exceeds safe analysis limits.",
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
    return { root, cleanup };
  } catch (error) {
    await cleanup();
    if (error instanceof RevisionCompareError) throw error;
    throw new RevisionCompareError(
      error instanceof Error
        ? `Could not extract the revision: ${error.message}`
        : "Could not extract the revision.",
      500,
    );
  }
}

async function git(
  cwd: string,
  args: readonly string[],
  signal?: AbortSignal,
): Promise<string> {
  try {
    const result = await exec("git", [...args], {
      cwd,
      signal,
      maxBuffer: 2 * 1024 * 1024,
    });
    return result.stdout.trim();
  } catch (error) {
    if (signal?.aborted)
      throw new RevisionCompareError("Comparison was canceled.", 499);
    if (isMissingGit(error))
      throw new RevisionCompareError("Git is not available on PATH.", 500);
    const stderr = commandErrorText(error);
    throw new RevisionCompareError(
      stderr || "Git could not read that revision.",
    );
  }
}

function isMissingGit(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}

function commandErrorText(error: unknown): string {
  if (typeof error !== "object" || error === null || !("stderr" in error))
    return error instanceof Error ? error.message : "";
  const stderr = error.stderr;
  if (typeof stderr === "string") return stderr.trim();
  if (stderr instanceof Uint8Array)
    return Buffer.from(stderr).toString("utf8").trim();
  return "";
}
