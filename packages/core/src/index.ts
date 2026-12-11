export { analyzeRepository } from "@insiderepo/analyzer";
export {
  compareRepositoryRevisions,
  RevisionCompareError,
} from "./compare-revisions";
export type {
  AnalysisProgress,
  ScanLimits,
  ScanOptions,
} from "@insiderepo/analyzer";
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
