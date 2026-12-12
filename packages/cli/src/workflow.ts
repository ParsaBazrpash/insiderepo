import { writeFile } from "node:fs/promises";
import path from "node:path";
import {
  analyzeRepository,
  resolveRepositoryInput,
  type ResolvedRepository,
} from "@insiderepo/core";
import { serializeGraph } from "@insiderepo/graph";
import type { KnowledgeGraph, RepositoryStatistics } from "@insiderepo/shared";
import type { ProgressReporter } from "./progress";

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

export type CommandContext = {
  stdout: { write: (text: string) => unknown };
  stderr: { write: (text: string) => unknown };
  reporter?: ProgressReporter;
  signal?: AbortSignal;
  fetch?: typeof globalThis.fetch;
};

export async function runAnalysisCommand(
  repositoryInput: string,
  options: AnalysisCommandOptions,
  context: CommandContext,
): Promise<void> {
  const controller = new AbortController();
  const removeCancellation = installCancellation(controller);
  const signal = context.signal
    ? AbortSignal.any([context.signal, controller.signal])
    : controller.signal;
  const reporter = options.progress ? context.reporter : undefined;
  let repository: ResolvedRepository | undefined;
  try {
    repository = await resolveRepository(repositoryInput, options, {
      ...context,
      reporter,
      signal,
    });
    const graph = await analyzeResolvedRepository(repository, options, {
      ...context,
      reporter,
      signal,
    });
    const serialized = `${serializeGraph(graph)}\n`;
    if (options.output) {
      const destination = path.resolve(options.output);
      await writeFile(destination, serialized, { encoding: "utf8", flag: "w" });
      reporter?.message(`Graph written to ${destination}`);
    } else context.stdout.write(serialized);
    if (options.stats) printStatistics(graph.statistics, context.stderr);
  } finally {
    reporter?.finish();
    removeCancellation();
    await repository?.cleanup?.();
  }
}

export async function resolveRepository(
  repositoryInput: string,
  options: RepositoryOptions,
  context: Pick<CommandContext, "reporter" | "signal" | "fetch">,
): Promise<ResolvedRepository> {
  return resolveRepositoryInput(repositoryInput, {
    ...(options.ref ? { revision: options.ref } : {}),
    ...(options.timeout ? { timeoutMs: options.timeout } : {}),
    ...(context.signal ? { signal: context.signal } : {}),
    ...(context.fetch ? { fetch: context.fetch } : {}),
    onProgress: context.reporter?.import,
  });
}

export async function analyzeResolvedRepository(
  repository: ResolvedRepository,
  options: RepositoryOptions,
  context: Pick<CommandContext, "reporter" | "signal">,
): Promise<KnowledgeGraph> {
  const graph = await analyzeRepository(repository.root, {
    exclusions: options.exclude ?? [],
    ...(context.signal ? { signal: context.signal } : {}),
    onProgress: context.reporter?.analysis,
  });
  return {
    ...graph,
    repository: { ...graph.repository, root: repository.displayName },
  };
}

export function printStatistics(
  statistics: RepositoryStatistics,
  stream: { write: (text: string) => unknown },
): void {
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
  stream.write(`${lines.join("\n")}\n`);
}

/**
 * The first SIGINT/SIGTERM aborts work so temporary imports and the local
 * server are cleaned up; a second signal falls through to Node's default exit.
 */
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
