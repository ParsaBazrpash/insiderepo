import { execFile, spawn } from "node:child_process";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { analyzeRepository, DEFAULT_SCAN_LIMITS } from "@insiderepo/analyzer";
import {
  compareArchitectures,
  type ArchitectureComparison,
} from "@insiderepo/graph";

const exec = promisify(execFile);
const MAX_SNAPSHOT_BYTES = 150 * 1024 * 1024;
const MAX_SNAPSHOT_ENTRIES = 25_000;
const MAX_TREE_LISTING_BYTES = 64 * 1024 * 1024;

/**
 * The analyzed repository's `.git/config` and `.gitattributes` are untrusted.
 * Only plumbing commands that never run filter drivers, hooks, pagers, or
 * fsmonitor are used, and every network transport is disabled so a partial
 * clone cannot trigger a lazy fetch.
 */
const SAFE_GIT_CONFIG = [
  "-c",
  "core.fsmonitor=false",
  "-c",
  "protocol.allow=never",
  "-c",
  "core.pager=cat",
];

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
  try {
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
      await headSnapshot.cleanup();
    }
  } finally {
    await baseSnapshot.cleanup();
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

export type TreeEntry = {
  mode: string;
  oid: string;
  size: number;
  path: string;
};

/**
 * Parses `git ls-tree -r -l -z` output and keeps regular files whose path is
 * safe to recreate below a snapshot root. Symbolic links, submodules, `.git`
 * components, and traversal segments are dropped.
 */
export function parseTreeListing(output: string): TreeEntry[] {
  const entries: TreeEntry[] = [];
  for (const record of output.split("\0")) {
    if (!record) continue;
    const tab = record.indexOf("\t");
    if (tab < 0) continue;
    const [mode, type, oid, size] = record.slice(0, tab).trim().split(/\s+/);
    const entryPath = record.slice(tab + 1);
    if (type !== "blob" || (mode !== "100644" && mode !== "100755")) continue;
    if (!oid || !/^[0-9a-f]{40,64}$/.test(oid)) continue;
    const bytes = Number(size);
    if (!Number.isSafeInteger(bytes) || bytes < 0) continue;
    if (!isSafeSnapshotPath(entryPath)) continue;
    entries.push({ mode, oid, size: bytes, path: entryPath });
  }
  return entries;
}

function isSafeSnapshotPath(value: string): boolean {
  if (!value || value.startsWith("/") || value.includes("\\")) return false;
  if (/^[A-Za-z]:/.test(value)) return false;
  return value
    .split("/")
    .every(
      (segment) =>
        segment !== "" &&
        segment !== "." &&
        segment !== ".." &&
        segment.toLowerCase() !== ".git" &&
        !hasControlCharacter(segment),
    );
}

async function extractCommit(
  repo: string,
  sha: string,
  signal?: AbortSignal,
): Promise<{ root: string; cleanup: () => Promise<void> }> {
  const parent = await mkdtemp(path.join(os.tmpdir(), "insiderepo-rev-"));
  const root = path.join(parent, "source");
  const cleanup = () => rm(parent, { recursive: true, force: true });
  try {
    await mkdir(root);
    const listing = await git(
      repo,
      ["ls-tree", "-r", "-l", "-z", sha],
      signal,
      MAX_TREE_LISTING_BYTES,
      false,
    );
    const entries = parseTreeListing(listing).filter(
      // The analyzer would skip larger files without creating graph nodes.
      (entry) => entry.size <= DEFAULT_SCAN_LIMITS.maxFileBytes,
    );
    if (entries.length > MAX_SNAPSHOT_ENTRIES)
      throw new RevisionCompareError(
        "The revision exceeds safe analysis limits.",
        413,
      );
    const totalBytes = entries.reduce((sum, entry) => sum + entry.size, 0);
    if (totalBytes > MAX_SNAPSHOT_BYTES)
      throw new RevisionCompareError(
        "The revision exceeds the 150 MB analysis limit.",
        413,
      );
    await writeBlobs(repo, root, entries, signal);
    return { root, cleanup };
  } catch (error) {
    await cleanup();
    if (error instanceof RevisionCompareError) throw error;
    if (signal?.aborted)
      throw new RevisionCompareError("Comparison was canceled.", 499);
    throw new RevisionCompareError(
      error instanceof Error
        ? `Could not extract the revision: ${error.message}`
        : "Could not extract the revision.",
      500,
    );
  }
}

/**
 * Streams raw blob content with `git cat-file --batch`, which applies no
 * smudge/clean filters, textconv drivers, or attribute conversions.
 */
async function writeBlobs(
  repo: string,
  root: string,
  entries: readonly TreeEntry[],
  signal?: AbortSignal,
): Promise<void> {
  if (entries.length === 0) return;
  const child = spawn("git", [...SAFE_GIT_CONFIG, "cat-file", "--batch"], {
    cwd: repo,
    env: gitEnvironment(),
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
    ...(signal ? { signal } : {}),
  });
  let stderr = "";
  child.stderr.on("data", (chunk: Buffer) => {
    stderr = `${stderr}${chunk.toString("utf8")}`.slice(-4_000);
  });
  const exited = new Promise<number | null>((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) => resolve(code));
  });
  child.stdin.on("error", () => undefined);
  child.stdin.end(`${entries.map((entry) => entry.oid).join("\n")}\n`);

  let buffered: Buffer = Buffer.alloc(0);
  let index = 0;
  try {
    for await (const data of child.stdout) {
      const chunk: unknown = data;
      if (!Buffer.isBuffer(chunk)) continue;
      buffered = buffered.length ? Buffer.concat([buffered, chunk]) : chunk;
      while (index < entries.length) {
        const newline = buffered.indexOf(10);
        if (newline < 0) break;
        const header = buffered.subarray(0, newline).toString("utf8");
        const [, type, size] = header.split(" ");
        const bytes = Number(size);
        if (type !== "blob" || !Number.isSafeInteger(bytes))
          throw new Error(`unexpected object header '${header.slice(0, 80)}'`);
        const end = newline + 1 + bytes;
        if (buffered.length < end + 1) break;
        const entry = entries[index];
        index += 1;
        if (entry)
          await writeSnapshotFile(
            root,
            entry,
            buffered.subarray(newline + 1, end),
          );
        buffered = buffered.subarray(end + 1);
      }
    }
  } catch (error) {
    child.kill("SIGKILL");
    await exited.catch(() => undefined);
    throw error;
  }
  const code = await exited;
  if (code !== 0 || index !== entries.length)
    throw new Error(stderr.trim() || `git cat-file exited with ${code}`);
}

async function writeSnapshotFile(
  root: string,
  entry: TreeEntry,
  content: Buffer,
): Promise<void> {
  const destination = path.resolve(root, ...entry.path.split("/"));
  const relative = path.relative(root, destination);
  if (!relative || relative.startsWith(`..${path.sep}`) || relative === "..")
    return;
  try {
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, content, { flag: "wx" });
  } catch (error) {
    // Case-insensitive filesystems can collide on names Git keeps distinct.
    if (!isPathConflict(error)) throw error;
  }
}

function isPathConflict(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "EEXIST" ||
      error.code === "ENOTDIR" ||
      error.code === "EISDIR")
  );
}

/** Removes inherited GIT_* variables that could redirect or reconfigure Git. */
function gitEnvironment(): NodeJS.ProcessEnv {
  const environment: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(process.env))
    if (!key.toUpperCase().startsWith("GIT_")) environment[key] = value;
  return {
    ...environment,
    NODE_ENV: process.env.NODE_ENV,
    GIT_TERMINAL_PROMPT: "0",
    GIT_NO_LAZY_FETCH: "1",
    GIT_OPTIONAL_LOCKS: "0",
  };
}

async function git(
  cwd: string,
  args: readonly string[],
  signal?: AbortSignal,
  maxBuffer = 2 * 1024 * 1024,
  trim = true,
): Promise<string> {
  try {
    const result = await exec("git", [...SAFE_GIT_CONFIG, ...args], {
      cwd,
      env: gitEnvironment(),
      signal,
      maxBuffer,
      windowsHide: true,
    });
    return trim ? result.stdout.trim() : result.stdout;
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
