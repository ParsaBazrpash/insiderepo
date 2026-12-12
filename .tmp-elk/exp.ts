import os from "node:os";
import path from "node:path";
import ELK from "../apps/web/node_modules/elkjs/lib/elk.bundled.js";
import { analyzeRepository } from "../packages/analyzer/src/index";
import { projectGraph, type GraphFilters } from "../apps/web/lib/graph-view";

const root = path.join(os.tmpdir(), "insiderepo-bench", process.argv[2] ?? "medium");
const graph = await analyzeRepository(root);
const filters: GraphFilters = {
  confidence: new Set(["verified", "inferred", "unresolved"]),
  showExternal: true, showUnresolved: true,
  languages: new Set(["javascript", "typescript"]),
  detailLevel: 3, impactDepth: 6, callDepth: 6,
};
const variants: Record<string, Record<string, string>> = {
  current: { "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX", "elk.edgeRouting": "ORTHOGONAL" },
  bk_orth: { "elk.layered.nodePlacement.strategy": "BRANDES_KOEPF", "elk.edgeRouting": "ORTHOGONAL" },
  ns_poly: { "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX", "elk.edgeRouting": "POLYLINE" },
  bk_poly_thor1: { "elk.layered.nodePlacement.strategy": "BRANDES_KOEPF", "elk.edgeRouting": "POLYLINE", "elk.layered.thoroughness": "1" },
  ns_orth_thor1: { "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX", "elk.edgeRouting": "ORTHOGONAL", "elk.layered.thoroughness": "1" },
};
for (const mode of ["modules", "functions"] as const) {
  for (const level of [2, 3] as const) {
    const p = projectGraph(graph, mode, { ...filters, detailLevel: level });
    for (const [name, opts] of Object.entries(variants)) {
      if (process.argv[3] && !process.argv[3].split(",").includes(name)) continue;
      const elk = new ELK();
      const t = performance.now();
      await elk.layout({
        id: "root",
        layoutOptions: { "elk.algorithm": "layered", "elk.direction": "RIGHT", "elk.spacing.nodeNode": "38", "elk.layered.spacing.nodeNodeBetweenLayers": "88", ...opts },
        children: p.nodes.map((n) => ({ id: n.id, width: 238, height: 74 })),
        edges: p.edges.map((e) => ({ id: e.id, sources: [e.source], targets: [e.target] })),
      });
      console.log(mode, level, `${p.nodes.length}n/${p.edges.length}e`, name, Math.round(performance.now() - t), "ms");
    }
  }
}
