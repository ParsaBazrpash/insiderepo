export {
  analyzeRepository,
  isWithinRoot,
  readRepositoryText,
} from "@insiderepo/analyzer";
export {
  compareRepositoryRevisions,
  RevisionCompareError,
} from "./compare-revisions";
export {
  DEFAULT_IMPORT_LIMITS,
  parseGitHubUrl,
  RepositoryInputError,
  resolveRepositoryInput,
  validateGitRevision,
} from "./repository-input";
export type {
  AnalysisProgress,
  ScanLimits,
  ScanOptions,
} from "@insiderepo/analyzer";
export type {
  GitHubRepositoryMetadata,
  RepositoryImportOptions,
  RepositoryImportProgress,
  ResolvedRepository,
} from "./repository-input";
import { findDependencyCycles } from "@insiderepo/graph";
import type { KnowledgeGraph } from "@insiderepo/shared";

export type GraphSummary = {
  nodes: number;
  relationships: number;
  cycles: number;
  verifiedRelationships: number;
};

export function summarizeGraph(graph: KnowledgeGraph): GraphSummary {
  return {
    nodes: graph.nodes.length,
    relationships: graph.edges.length,
    cycles: findDependencyCycles(graph.edges).length,
    verifiedRelationships: graph.edges.filter(
      (edge) => edge.confidence === "verified",
    ).length,
  };
}
