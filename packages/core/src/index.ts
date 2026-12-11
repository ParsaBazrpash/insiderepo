import { findDependencyCycles } from "@insiderepo/graph";
import type { ArchitectureGraph } from "@insiderepo/shared";

export type GraphSummary = {
  nodes: number;
  relationships: number;
  cycles: number;
  certainRelationships: number;
};

export function summarizeGraph(graph: ArchitectureGraph): GraphSummary {
  return {
    nodes: graph.nodes.length,
    relationships: graph.edges.length,
    cycles: findDependencyCycles(graph.edges).length,
    certainRelationships: graph.edges.filter(
      (edge) => edge.confidence === "certain",
    ).length,
  };
}
