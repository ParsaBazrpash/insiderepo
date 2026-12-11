import {
  GRAPH_SCHEMA_VERSION,
  type KnowledgeGraph,
  type RepositoryStatistics,
} from "@insiderepo/shared";
import { detectRepository } from "./repository-detection";
import { scanRepository } from "./scanner";
import { analyzeTypeScriptRepository } from "./typescript-analyzer";
import type { AnalyzerCapabilities, ScanOptions } from "./types";

export const ANALYSIS_VERSION = "0.3.0";

export const ANALYZER_CAPABILITIES: AnalyzerCapabilities = {
  languages: ["javascript", "typescript"],
  frameworks: ["nextjs", "react", "express", "nodejs"],
  relationships: [
    "contains",
    "declares",
    "imports",
    "dynamic-imports",
    "exports",
    "re-exports",
    "calls",
    "extends",
    "handles-route",
    "entry-point",
  ],
  safeRepositoryReading: true,
  executesRepositoryCode: false,
};

export async function analyzeRepository(
  root: string,
  options: ScanOptions & { generatedAt?: string } = {},
): Promise<KnowledgeGraph> {
  const inventory = await scanRepository(root, options);
  options.onProgress?.({
    phase: "detecting",
    completed: 0,
    total: inventory.files.length,
  });
  const { detection, diagnostics: detectionDiagnostics } =
    await detectRepository(inventory);
  const parsed = await analyzeTypeScriptRepository(
    inventory,
    detection,
    options,
  );
  options.onProgress?.({ phase: "building", completed: 0, total: 1 });
  const statistics: RepositoryStatistics = {
    discoveredFiles: inventory.files.length + inventory.skippedFiles,
    analyzedFiles: inventory.files.filter((file) => file.language).length,
    skippedFiles: inventory.skippedFiles,
    sourceBytes: inventory.files
      .filter((file) => file.language)
      .reduce((sum, file) => sum + file.size, 0),
    directories: inventory.directories.length,
    ...parsed.counters,
  };
  const graph: KnowledgeGraph = {
    schemaVersion: GRAPH_SCHEMA_VERSION,
    analysisVersion: ANALYSIS_VERSION,
    generatedAt: options.generatedAt ?? new Date().toISOString(),
    repository: { ...detection.metadata, entryPoints: parsed.entryPoints },
    statistics,
    nodes: parsed.nodes,
    edges: parsed.edges,
    diagnostics: [
      ...inventory.diagnostics,
      ...detectionDiagnostics,
      ...parsed.diagnostics,
    ],
  };
  options.onProgress?.({ phase: "complete", completed: 1, total: 1 });
  return graph;
}
