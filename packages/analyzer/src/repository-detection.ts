import { CONFIG_FILE_BYTES, readRepositoryText } from "./safe-read";
import path from "node:path";
import type {
  AnalysisDiagnostic,
  FrameworkDetection,
  RepositoryMetadata,
  WorkspacePackage,
} from "@insiderepo/shared";
import { toPosixPath } from "./path-utils";
import type {
  PackageManifest,
  RepositoryDetection,
  RepositoryInventory,
} from "./types";

export async function detectRepository(
  inventory: RepositoryInventory,
): Promise<{
  detection: RepositoryDetection;
  diagnostics: AnalysisDiagnostic[];
}> {
  const diagnostics: AnalysisDiagnostic[] = [];
  const manifests = new Map<string, PackageManifest>();
  const inventoryPaths = new Set(inventory.files.map((file) => file.path));

  for (const file of inventory.files) {
    if (path.posix.basename(file.path) !== "package.json") continue;
    try {
      const parsed = JSON.parse(
        await readRepositoryText(file.absolutePath, CONFIG_FILE_BYTES),
      ) as unknown;
      if (!isRecord(parsed))
        throw new Error("Manifest root must be an object.");
      manifests.set(file.path, normalizeManifest(parsed));
    } catch (error) {
      diagnostics.push({
        code: "manifest-invalid",
        severity: "warning",
        message: errorMessage(error),
        path: file.path,
      });
    }
  }

  const rootManifest = manifests.get("package.json");
  const workspacePatterns = await readWorkspacePatterns(
    inventory,
    rootManifest,
    diagnostics,
  );
  const workspaces = discoverWorkspaces(manifests, workspacePatterns);
  const repositoryManifests = new Map<string, PackageManifest>();
  if (rootManifest) repositoryManifests.set("package.json", rootManifest);
  for (const workspace of workspaces) {
    const manifestPath = `${workspace.path}/package.json`;
    const manifest = manifests.get(manifestPath);
    if (manifest) repositoryManifests.set(manifestPath, manifest);
  }
  const frameworks = detectFrameworks(repositoryManifests, inventoryPaths);
  const packageManager = detectPackageManager(inventoryPaths, rootManifest);
  const entryPoints = detectEntryPoints(repositoryManifests, inventoryPaths);
  const name = rootManifest?.name ?? path.basename(inventory.root);
  const metadata: RepositoryMetadata = {
    name,
    root: inventory.root,
    ...(packageManager ? { packageManager } : {}),
    isMonorepo: workspaces.length > 0,
    workspaces,
    frameworks,
    entryPoints,
  };
  const tsconfigPaths = inventory.files
    .filter((file) => /(^|\/)tsconfig(?:\.[^/]+)?\.json$/.test(file.path))
    .map((file) => file.path);
  return {
    detection: { metadata, packageManifests: manifests, tsconfigPaths },
    diagnostics,
  };
}

function detectFrameworks(
  manifests: ReadonlyMap<string, PackageManifest>,
  files: ReadonlySet<string>,
): FrameworkDetection[] {
  const dependencyEvidence = new Map<string, string[]>();
  for (const [manifestPath, manifest] of manifests) {
    const dependencies = {
      ...manifest.dependencies,
      ...manifest.devDependencies,
      ...manifest.peerDependencies,
    };
    for (const name of Object.keys(dependencies)) {
      const evidence = dependencyEvidence.get(name) ?? [];
      evidence.push(`${manifestPath}#${name}`);
      dependencyEvidence.set(name, evidence);
    }
  }
  const results: FrameworkDetection[] = [];
  add("nextjs", "next");
  add("react", "react");
  add("express", "express");
  if (
    manifests.size > 0 ||
    [...files].some((file) => /\.[cm]?[jt]sx?$/.test(file))
  ) {
    results.push({
      name: "nodejs",
      confidence: "inferred",
      evidence: manifests.has("package.json")
        ? ["package.json"]
        : ["JavaScript/TypeScript source"],
    });
  }
  return results.sort((a, b) => a.name.localeCompare(b.name));

  function add(name: FrameworkDetection["name"], dependency: string) {
    const evidence = dependencyEvidence.get(dependency);
    if (evidence)
      results.push({
        name,
        confidence: "verified",
        evidence: [...evidence].sort(),
      });
  }
}

function discoverWorkspaces(
  manifests: ReadonlyMap<string, PackageManifest>,
  patterns: readonly string[],
): WorkspacePackage[] {
  if (patterns.length === 0) return [];
  const regexes = patterns.map(globToRegExp);
  const packages: WorkspacePackage[] = [];
  for (const [manifestPath, manifest] of manifests) {
    if (manifestPath === "package.json") continue;
    const packagePath = path.posix.dirname(manifestPath);
    if (!regexes.some((regex) => regex.test(packagePath))) continue;
    packages.push({
      name: manifest.name ?? packagePath,
      path: packagePath,
      ...(manifest.version ? { version: manifest.version } : {}),
      private: manifest.private === true,
    });
  }
  return packages.sort((a, b) => a.path.localeCompare(b.path));
}

async function readWorkspacePatterns(
  inventory: RepositoryInventory,
  rootManifest: PackageManifest | undefined,
  diagnostics: AnalysisDiagnostic[],
): Promise<string[]> {
  const declared = Array.isArray(rootManifest?.workspaces)
    ? rootManifest.workspaces
    : rootManifest?.workspaces?.packages;
  if (declared) return [...declared];
  const pnpmWorkspace = inventory.files.find(
    (file) =>
      file.path === "pnpm-workspace.yaml" || file.path === "pnpm-workspace.yml",
  );
  if (!pnpmWorkspace) return [];
  try {
    const text = await readRepositoryText(
      pnpmWorkspace.absolutePath,
      CONFIG_FILE_BYTES,
    );
    return [...text.matchAll(/^\s*-\s*["']?([^"'#\r\n]+)["']?\s*$/gm)]
      .map((match) => match[1]?.trim())
      .filter((value): value is string => Boolean(value));
  } catch (error) {
    diagnostics.push({
      code: "workspace-config-unreadable",
      severity: "warning",
      message: errorMessage(error),
      path: pnpmWorkspace.path,
    });
    return [];
  }
}

function detectPackageManager(
  files: ReadonlySet<string>,
  manifest?: PackageManifest,
): RepositoryMetadata["packageManager"] | undefined {
  if (
    files.has("pnpm-lock.yaml") ||
    files.has("pnpm-workspace.yaml") ||
    files.has("pnpm-workspace.yml")
  )
    return "pnpm";
  if (files.has("yarn.lock")) return "yarn";
  if (files.has("bun.lock") || files.has("bun.lockb")) return "bun";
  if (files.has("package-lock.json") || manifest) return "npm";
  return undefined;
}

function detectEntryPoints(
  manifests: ReadonlyMap<string, PackageManifest>,
  files: ReadonlySet<string>,
): string[] {
  const entries = new Set<string>();
  for (const [manifestPath, manifest] of manifests) {
    const base =
      path.posix.dirname(manifestPath) === "."
        ? ""
        : path.posix.dirname(manifestPath);
    const candidates = [manifest.main, manifest.module, manifest.types];
    if (typeof manifest.bin === "string") candidates.push(manifest.bin);
    else if (manifest.bin) candidates.push(...Object.values(manifest.bin));
    for (const candidate of candidates) {
      if (!candidate) continue;
      const normalized = toPosixPath(
        path.posix.normalize(path.posix.join(base, candidate)),
      ).replace(/^\.\//, "");
      if (files.has(normalized)) entries.add(normalized);
    }
  }
  for (const candidate of [
    "src/index.ts",
    "src/index.tsx",
    "src/index.js",
    "index.ts",
    "index.js",
    "server.ts",
    "server.js",
  ])
    if (files.has(candidate)) entries.add(candidate);
  return [...entries].sort();
}

function globToRegExp(pattern: string): RegExp {
  const normalized = pattern.replace(/^\.\//, "").replace(/\/$/, "");
  let expression = "^";
  for (let index = 0; index < normalized.length; index += 1) {
    const character = normalized[index];
    if (character === "*" && normalized[index + 1] === "*") {
      expression += ".*";
      index += 1;
    } else if (character === "*") expression += "[^/]*";
    else expression += character?.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`${expression}$`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeManifest(value: Record<string, unknown>): PackageManifest {
  const manifest: PackageManifest = {};
  for (const key of [
    "name",
    "version",
    "type",
    "main",
    "module",
    "types",
  ] as const) {
    if (typeof value[key] === "string") manifest[key] = value[key];
  }
  if (typeof value.private === "boolean") manifest.private = value.private;
  if (typeof value.bin === "string") manifest.bin = value.bin;
  else if (isStringRecord(value.bin)) manifest.bin = value.bin;
  for (const key of [
    "dependencies",
    "devDependencies",
    "peerDependencies",
    "scripts",
  ] as const) {
    if (isStringRecord(value[key])) manifest[key] = value[key];
  }
  if (isStringArray(value.workspaces)) manifest.workspaces = value.workspaces;
  else if (
    isRecord(value.workspaces) &&
    isStringArray(value.workspaces.packages)
  )
    manifest.workspaces = { packages: value.workspaces.packages };
  return manifest;
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return (
    isRecord(value) &&
    Object.values(value).every((item) => typeof item === "string")
  );
}

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
