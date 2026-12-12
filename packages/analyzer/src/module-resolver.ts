import { CONFIG_FILE_BYTES, readRepositoryText } from "./safe-read";
import path from "node:path";
import ts from "typescript";
import type { AnalysisDiagnostic } from "@insiderepo/shared";
import { toPosixPath } from "./path-utils";
import type { RepositoryDetection, RepositoryInventory } from "./types";

export type ModuleResolution =
  | { kind: "internal"; path: string; provenance: "typescript-resolution" }
  | { kind: "external"; packageName: string; provenance: "syntax" }
  | {
      kind: "unresolved";
      specifier: string;
      provenance: "typescript-resolution";
    };

type AliasConfig = {
  directory: string;
  baseUrl: string;
  paths: Readonly<Record<string, readonly string[]>>;
};

const SOURCE_EXTENSIONS = [
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
];

export async function createModuleResolver(
  inventory: RepositoryInventory,
  detection: RepositoryDetection,
): Promise<{
  resolve: (fromFile: string, specifier: string) => ModuleResolution;
  diagnostics: AnalysisDiagnostic[];
}> {
  const files = new Set(inventory.files.map((file) => file.path));
  const diagnostics: AnalysisDiagnostic[] = [];
  const aliases = await loadAliasConfigs(
    inventory,
    detection.tsconfigPaths,
    diagnostics,
  );
  const workspaceByName = new Map(
    detection.metadata.workspaces.map((workspace) => [
      workspace.name,
      workspace,
    ]),
  );

  return { resolve, diagnostics };

  function resolve(fromFile: string, specifier: string): ModuleResolution {
    if (specifier.startsWith(".") || specifier.startsWith("/")) {
      const candidate = specifier.startsWith("/")
        ? specifier.slice(1)
        : path.posix.join(path.posix.dirname(fromFile), specifier);
      const resolved = resolveFile(candidate, files);
      return resolved
        ? {
            kind: "internal",
            path: resolved,
            provenance: "typescript-resolution",
          }
        : {
            kind: "unresolved",
            specifier,
            provenance: "typescript-resolution",
          };
    }

    for (const config of nearestFirst(aliases, fromFile)) {
      const best = bestAliasMatch(config.paths, specifier);
      if (!best) continue;
      for (const replacement of best.replacements) {
        const substituted = replacement.replace("*", best.match);
        const candidate = path.posix.normalize(
          path.posix.join(config.directory, config.baseUrl, substituted),
        );
        const resolved = resolveFile(candidate, files);
        if (resolved)
          return {
            kind: "internal",
            path: resolved,
            provenance: "typescript-resolution",
          };
      }
      // TypeScript falls back to package resolution when a catch-all
      // pattern such as "*" maps nowhere; a specific alias that fails to
      // resolve is a broken local reference.
      if (best.prefix === "") break;
      return {
        kind: "unresolved",
        specifier,
        provenance: "typescript-resolution",
      };
    }

    const packageName = getPackageName(specifier);
    const workspace = workspaceByName.get(packageName);
    if (workspace) {
      const subpath =
        specifier === packageName
          ? ""
          : specifier.slice(packageName.length + 1);
      const manifest = detection.packageManifests.get(
        `${workspace.path}/package.json`,
      );
      const candidates = subpath
        ? [path.posix.join(workspace.path, subpath)]
        : [
            manifest?.module,
            manifest?.main,
            manifest?.types,
            "src/index",
            "index",
          ]
            .filter((value): value is string => Boolean(value))
            .map((value) => path.posix.join(workspace.path, value));
      for (const candidate of candidates) {
        const resolved = resolveFile(candidate, files);
        if (resolved)
          return {
            kind: "internal",
            path: resolved,
            provenance: "typescript-resolution",
          };
      }
      return {
        kind: "unresolved",
        specifier,
        provenance: "typescript-resolution",
      };
    }
    return { kind: "external", packageName, provenance: "syntax" };
  }
}

function resolveFile(
  candidateInput: string,
  files: ReadonlySet<string>,
): string | undefined {
  const normalized = toPosixPath(path.posix.normalize(candidateInput))
    .replace(/^\.\//, "")
    .replace(/\/+$/, "");
  // `require("..")` from a top-level directory names the repository root.
  const candidate = normalized === "." ? "" : normalized;
  const extension = path.posix.extname(candidate);
  const withoutExtension = extension
    ? candidate.slice(0, -extension.length)
    : candidate;
  const directCandidates = !candidate
    ? []
    : extension
      ? [
          candidate,
          ...SOURCE_EXTENSIONS.map(
            (sourceExtension) => `${withoutExtension}${sourceExtension}`,
          ),
        ]
      : SOURCE_EXTENSIONS.map(
          (sourceExtension) => `${candidate}${sourceExtension}`,
        );
  const indexCandidates = SOURCE_EXTENSIONS.map((sourceExtension) =>
    candidate
      ? `${candidate}/index${sourceExtension}`
      : `index${sourceExtension}`,
  );
  return [...directCandidates, ...indexCandidates].find((value) =>
    files.has(value),
  );
}

async function loadAliasConfigs(
  inventory: RepositoryInventory,
  configPaths: readonly string[],
  diagnostics: AnalysisDiagnostic[],
): Promise<AliasConfig[]> {
  const inventoryByPath = new Map(
    inventory.files.map((file) => [file.path, file]),
  );
  const results: AliasConfig[] = [];
  for (const configPath of configPaths) {
    const file = inventoryByPath.get(configPath);
    if (!file) continue;
    try {
      const parsed = ts.parseConfigFileTextToJson(
        configPath,
        await readRepositoryText(file.absolutePath, CONFIG_FILE_BYTES),
      );
      if (parsed.error)
        throw new Error(
          ts.flattenDiagnosticMessageText(parsed.error.messageText, " "),
        );
      const config = isRecord(parsed.config) ? parsed.config : {};
      const compilerOptions = isRecord(config.compilerOptions)
        ? config.compilerOptions
        : {};
      const paths = isPaths(compilerOptions.paths) ? compilerOptions.paths : {};
      const baseUrl =
        typeof compilerOptions.baseUrl === "string"
          ? compilerOptions.baseUrl
          : ".";
      results.push({
        directory:
          path.posix.dirname(configPath) === "."
            ? ""
            : path.posix.dirname(configPath),
        baseUrl,
        paths,
      });
    } catch (error) {
      diagnostics.push({
        code: "tsconfig-invalid",
        severity: "warning",
        message: errorMessage(error),
        path: configPath,
      });
    }
  }
  return results.sort((a, b) => b.directory.length - a.directory.length);
}

function nearestFirst(
  configs: readonly AliasConfig[],
  fromFile: string,
): AliasConfig[] {
  const directory = path.posix.dirname(fromFile);
  return configs.filter(
    (config) =>
      config.directory === "" ||
      directory === config.directory ||
      directory.startsWith(`${config.directory}/`),
  );
}

/**
 * Mirrors TypeScript's `paths` selection: an exact pattern wins, otherwise
 * the wildcard pattern with the longest matching prefix.
 */
function bestAliasMatch(
  paths: Readonly<Record<string, readonly string[]>>,
  specifier: string,
):
  | { match: string; prefix: string; replacements: readonly string[] }
  | undefined {
  let best:
    | { match: string; prefix: string; replacements: readonly string[] }
    | undefined;
  for (const [pattern, replacements] of Object.entries(paths)) {
    const star = pattern.indexOf("*");
    if (star < 0) {
      if (pattern === specifier)
        return { match: "", prefix: pattern, replacements };
      continue;
    }
    const prefix = pattern.slice(0, star);
    const suffix = pattern.slice(star + 1);
    if (
      specifier.length < prefix.length + suffix.length ||
      !specifier.startsWith(prefix) ||
      !specifier.endsWith(suffix)
    )
      continue;
    if (best && best.prefix.length >= prefix.length) continue;
    best = {
      match: specifier.slice(prefix.length, specifier.length - suffix.length),
      prefix,
      replacements,
    };
  }
  return best;
}

function getPackageName(specifier: string): string {
  const parts = specifier.split("/");
  return specifier.startsWith("@")
    ? parts.slice(0, 2).join("/")
    : (parts[0] ?? specifier);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isPaths(value: unknown): value is Record<string, readonly string[]> {
  return (
    isRecord(value) &&
    Object.values(value).every(
      (item) =>
        Array.isArray(item) && item.every((entry) => typeof entry === "string"),
    )
  );
}
function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
