import { writeFile } from "node:fs/promises";
import path from "node:path";
import {
  analyzeRepository,
  resolveRepositoryInput,
  type AnalysisProgress,
  type RepositoryImportProgress,
  type ResolvedRepository,
} from "@insiderepo/core";
import { serializeGraph } from "@insiderepo/graph";
import type { KnowledgeGraph, RepositoryStatistics } from "@insiderepo/shared";

export type RepositoryOptions = {
  exclude?: string[];
  ref?: string;
  timeout?: number;
  stats?: boolean;
};

export type AnalysisCommandOptions = RepositoryOptions & {
  output?: string;
  progress?: boolean;
};

export async function runAnalysisCommand(
  repositoryInput: string,
  options: AnalysisCommandOptions,
): Promise<void> {
  const controller = new AbortController();
  const removeCancellation = installCancellation(controller);
  let repository: ResolvedRepository | undefined;
  try {
    repository = await resolveRepository(
      repositoryInput,
      options,
      controller.signal,
    );
    const graph = await analyzeResolvedRepository(
      repository,
      options,
      controller.signal,
    );
    const serialized = `${serializeGraph(graph)}\n`;
    if (options.output)
      await writeFile(path.resolve(options.output), serialized, {
        encoding: "utf8",
        flag: "w",
      });
    else process.stdout.write(serialized);
    if (options.stats) printStatistics(graph.statistics);
  } finally {
    removeCancellation();
    await repository?.cleanup?.();
  }
}

export async function resolveRepository(
  repositoryInput: string,
  options: RepositoryOptions & { progress?: boolean },
  signal: AbortSignal,
): Promise<ResolvedRepository> {
  return resolveRepositoryInput(repositoryInput, {
    ...(options.ref ? { revision: options.ref } : {}),
    ...(options.timeout ? { timeoutMs: options.timeout } : {}),
    signal,
    onProgress: options.progress ? printImportProgress : undefined,
  });
}

export async function analyzeResolvedRepository(
  repository: ResolvedRepository,
  options: RepositoryOptions & { progress?: boolean },
  signal: AbortSignal,
): Promise<KnowledgeGraph> {
  const graph = await analyzeRepository(repository.root, {
    exclusions: options.exclude ?? [],
    signal,
    onProgress: options.progress ? printAnalysisProgress : undefined,
  });
  return {
    ...graph,
    repository: { ...graph.repository, root: repository.displayName },
  };
}

export function printStatistics(statistics: RepositoryStatistics): void {
  const lines = [
    "Analysis statistics",
    `  Files discovered: ${statistics.discoveredFiles.toLocaleString()}`,
    `  Files analyzed:   ${statistics.analyzedFiles.toLocaleString()}`,
    `  Files skipped:    ${statistics.skippedFiles.toLocaleString()}`,
    `  Source bytes:     ${statistics.sourceBytes.toLocaleString()}`,
    `  Lines:            ${statistics.lines.toLocaleString()}`,
    `  Graph symbols:    ${(statistics.functions + statistics.classes + statistics.interfaces + statistics.typeAliases + statistics.methods).toLocaleString()}`,
    `  Dependencies:     ${statistics.moduleDependencies.toLocaleString()}`,
    `  Unresolved refs:  ${statistics.unresolvedReferences.toLocaleString()}`,
  ];
  process.stderr.write(`${lines.join("\n")}\n`);
}

export function installCancellation(controller: AbortController): () => void {
  const cancel = () => {
    if (!controller.signal.aborted)
      controller.abort(new DOMException("Operation interrupted", "AbortError"));
  };
  process.once("SIGINT", cancel);
  process.once("SIGTERM", cancel);
  return () => {
    process.off("SIGINT", cancel);
    process.off("SIGTERM", cancel);
  };
}

function printImportProgress(progress: RepositoryImportProgress) {
  const total = progress.total === undefined ? "" : `/${progress.total}`;
  process.stderr.write(
    `import:${progress.phase} ${progress.completed}${total}\n`,
  );
}

function printAnalysisProgress(progress: AnalysisProgress) {
  const total = progress.total === undefined ? "" : `/${progress.total}`;
  const currentPath = progress.currentPath ? ` ${progress.currentPath}` : "";
  process.stderr.write(
    `analysis:${progress.phase} ${progress.completed}${total}${currentPath}\n`,
  );
}
