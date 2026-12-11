import type { ArchitectureEdge } from "@insiderepo/shared";

export type DependencyCycle = { nodeIds: string[] };

export function findDependencyCycles(
  edges: readonly ArchitectureEdge[],
): DependencyCycle[] {
  const dependencyEdges = edges.filter((edge) => edge.kind !== "contains");
  const adjacency = new Map<string, string[]>();
  for (const edge of dependencyEdges) {
    const targets = adjacency.get(edge.source) ?? [];
    targets.push(edge.target);
    adjacency.set(edge.source, targets);
  }

  const cycles = new Map<string, DependencyCycle>();
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const stack: string[] = [];

  function visit(nodeId: string) {
    if (visiting.has(nodeId)) {
      const start = stack.indexOf(nodeId);
      const cycle = stack.slice(start);
      const canonical = canonicalizeCycle(cycle);
      cycles.set(canonical.join("\0"), { nodeIds: canonical });
      return;
    }
    if (visited.has(nodeId)) return;

    visiting.add(nodeId);
    stack.push(nodeId);
    for (const target of adjacency.get(nodeId) ?? []) visit(target);
    stack.pop();
    visiting.delete(nodeId);
    visited.add(nodeId);
  }

  const nodeIds = new Set(
    dependencyEdges.flatMap((edge) => [edge.source, edge.target]),
  );
  for (const nodeId of [...nodeIds].sort()) visit(nodeId);
  return [...cycles.values()].sort((a, b) =>
    a.nodeIds.join().localeCompare(b.nodeIds.join()),
  );
}

function canonicalizeCycle(cycle: string[]): string[] {
  if (cycle.length < 2) return cycle;
  const rotations = cycle.map((_, index) => [
    ...cycle.slice(index),
    ...cycle.slice(0, index),
  ]);
  return (
    rotations.sort((a, b) => a.join("\0").localeCompare(b.join("\0")))[0] ??
    cycle
  );
}
