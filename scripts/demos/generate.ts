import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { promisify } from "node:util";
import {
  buildOnboardingGuide,
  exploreStaticCallPaths,
  exportMermaid,
  findDependencyCycles,
  GraphIndex,
  inspectChangeImpact,
  listCallStartNodes,
} from "../../packages/graph/src/index";
import type {
  GraphEdge,
  GraphNode,
  KnowledgeGraph,
} from "../../packages/shared/src/index";

const run = promisify(execFile);
const root = findWorkspaceRoot(import.meta.dirname);
const cli = path.join(root, "packages/cli/dist/index.js");
const output = path.join(root, "docs/demos/README.md");
const offline = process.argv.includes("--offline");

type DemoCase = {
  title: string;
  target: string;
  ref?: string;
  attribution?: string;
  impact: string;
  callStart?: { path: string; name: string };
};

const CASES: readonly DemoCase[] = [
  {
    title: "Storefront (original demo repository)",
    target: "examples/storefront",
    impact: "module:src/lib/money.ts",
    callStart: { path: "app/api/checkout/route.ts", name: "POST" },
  },
  {
    title: "Circular dependency fixture",
    target: "tests/fixtures/circular",
    impact: "module:src/a.ts",
  },
  {
    title: "Express 5.1.0 (public GitHub import)",
    target: "https://github.com/expressjs/express",
    ref: "v5.1.0",
    attribution:
      "[Express](https://github.com/expressjs/express) is MIT licensed, © its authors. No Express source is copied here; only file paths, counts, and line references from InsideRepo's output.",
    impact: "module:lib/utils.js",
    callStart: { path: "lib/application.js", name: "set" },
  },
];

function findWorkspaceRoot(start: string): string {
  for (let directory = start; ; directory = path.dirname(directory)) {
    if (existsSync(path.join(directory, "pnpm-workspace.yaml")))
      return directory;
    if (path.dirname(directory) === directory)
      throw new Error("Run this script inside the InsideRepo workspace.");
  }
}

async function analyze(demo: DemoCase) {
  const args = [cli, "analyze", demo.target, "--stats"];
  if (demo.ref) args.push("--ref", demo.ref);
  const { stdout, stderr } = await run(process.execPath, args, {
    cwd: root,
    maxBuffer: 512 * 1024 * 1024,
  });
  const graph = JSON.parse(stdout) as KnowledgeGraph;
  return { graph, stats: stderr.trim(), command: commandLine(demo) };
}

function commandLine(demo: DemoCase): string {
  return [
    "insiderepo analyze",
    demo.target,
    ...(demo.ref ? ["--ref", demo.ref] : []),
    "--stats > graph.json",
  ].join(" ");
}

function count<T>(items: readonly T[], key: (item: T) => string) {
  const counts = new Map<string, number>();
  for (const item of items)
    counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
  return [...counts].sort(([a], [b]) => a.localeCompare(b));
}

function label(graph: KnowledgeGraph, id: string): string {
  const node = graph.nodes.find((candidate) => candidate.id === id);
  if (!node) return id;
  return node.kind === "module" || node.kind === "file"
    ? `\`${node.path ?? node.name}\``
    : `\`${node.name}\`${node.path ? ` (${node.path})` : ""}`;
}

function at(reference: { file: string; line: number } | undefined) {
  return reference ? `${reference.file}:${reference.line}` : "no location";
}

function moduleDiagram(graph: KnowledgeGraph): string {
  const modules = graph.nodes.filter((node) => node.kind === "module");
  const ids = new Map(modules.map((node, index) => [node.id, `m${index}`]));
  const lines = ["flowchart LR"];
  for (const node of modules)
    lines.push(`  ${ids.get(node.id)}["${node.path ?? node.name}"]`);
  const seen = new Set<string>();
  for (const edge of graph.edges) {
    if (edge.kind !== "imports" || edge.confidence === "unresolved") continue;
    const source = ids.get(edge.source);
    const target = ids.get(edge.target);
    const key = `${source}->${target}`;
    if (!source || !target || seen.has(key)) continue;
    seen.add(key);
    lines.push(`  ${source} --> ${target}`);
  }
  return lines.join("\n");
}

function section(demo: DemoCase, graph: KnowledgeGraph, stats: string) {
  const lines: string[] = [];
  const index = GraphIndex.for(graph);
  lines.push(`## ${demo.title}`, "");
  if (demo.attribution) lines.push(demo.attribution, "");
  lines.push("```bash", commandLine(demo), "```", "", "```text", stats, "```");

  lines.push("", "### Architecture exploration", "");
  lines.push(
    `Detected frameworks: ${graph.repository.frameworks.map((framework) => `${framework.name} (${framework.confidence})`).join(", ") || "none"}. Entry points: ${graph.repository.entryPoints.map((entry) => `\`${entry}\``).join(", ") || "none detected"}. Package manager: ${graph.repository.packageManager ?? "unknown"}.`,
    "",
    "| Node kind | Count |",
    "| --- | ---: |",
    ...count(graph.nodes, (node) => node.kind).map(
      ([kind, total]) => `| ${kind} | ${total} |`,
    ),
    "",
    "| Relationship · confidence | Count |",
    "| --- | ---: |",
    ...count(graph.edges, (edge) => `${edge.kind} · ${edge.confidence}`).map(
      ([kind, total]) => `| ${kind} | ${total} |`,
    ),
  );

  const endpoints = graph.nodes
    .filter((node) => node.kind === "api-endpoint")
    .map((node) => `- \`${node.name}\` (${at(node.source)})`)
    .sort();
  if (endpoints.length > 0)
    lines.push(
      "",
      "Detected API routes (inferred from framework conventions):",
      "",
      ...endpoints,
    );

  const guide = buildOnboardingGuide(graph);
  if (guide.readingOrder.length > 0)
    lines.push(
      "",
      "Suggested reading order from the onboarding guide:",
      "",
      ...guide.readingOrder
        .slice(0, 6)
        .map(
          (step, position) => `${position + 1}. ${step.label}: ${step.reason}`,
        ),
    );

  lines.push("", "### Dependency graph", "");
  const modules = graph.nodes.filter((node) => node.kind === "module");
  if (modules.length <= 30) {
    lines.push(
      "Verified module imports, rendered from the graph JSON:",
      "",
      "```mermaid",
      moduleDiagram(graph),
      "```",
    );
  } else {
    const ranked = modules
      .map((node) => ({
        node,
        dependents: index
          .reverseDependencies(node.id)
          .filter((dependent) => dependent.kind === "module").length,
      }))
      .sort(
        (a, b) =>
          b.dependents - a.dependents ||
          (a.node.path ?? "").localeCompare(b.node.path ?? ""),
      )
      .slice(0, 8);
    lines.push(
      `${modules.length} modules is too many for one readable diagram. Most-imported modules:`,
      "",
      "| Module | Direct module dependents |",
      "| --- | ---: |",
      ...ranked.map(
        ({ node, dependents }) => `| \`${node.path}\` | ${dependents} |`,
      ),
    );
  }

  lines.push("", "### Change impact analysis", "");
  const impact = inspectChangeImpact(graph, demo.impact, { maxDepth: 6 });
  lines.push(
    `If ${label(graph, demo.impact)} changes, InsideRepo reports **${impact.direct.length} direct** and **${impact.transitive.length} transitive** potential dependents${impact.truncated ? " (truncated)" : ""}.`,
    "",
    ...[...impact.direct, ...impact.transitive]
      .slice(0, 10)
      .map(
        (item) =>
          `- ${label(graph, item.nodeId)} at depth ${item.depth}, via ${item.path.map((id) => label(graph, id)).join(" → ")}${item.inCycle ? " (in a cycle)" : ""}`,
      ),
  );
  const impactTotal = impact.direct.length + impact.transitive.length;
  if (impactTotal > 10) lines.push(`- …and ${impactTotal - 10} more`);
  if (impact.relatedTests.length > 0) {
    const shown = impact.relatedTests.slice(0, 8);
    lines.push(
      "",
      `Related tests (${impact.relatedTests.length}):`,
      "",
      ...shown.map(
        (test) =>
          `- \`${test.path ?? test.nodeId}\` (${test.match}, ${test.confidence})`,
      ),
    );
    if (impact.relatedTests.length > shown.length)
      lines.push(`- …and ${impact.relatedTests.length - shown.length} more`);
  }
  lines.push("", `> ${impact.limitation}`);

  if (demo.callStart) {
    lines.push("", "### Function path exploration", "");
    const { path: startPath, name } = demo.callStart;
    const matches = (node: GraphNode) =>
      node.name === name && (node.path ?? node.source?.file) === startPath;
    const start =
      listCallStartNodes(graph).find(matches) ??
      graph.nodes.find(
        (node) =>
          (node.kind === "function" || node.kind === "method") && matches(node),
      );
    if (!start) {
      lines.push(`No call start node named \`${name}\` in \`${startPath}\`.`);
    } else {
      const calls = exploreStaticCallPaths(graph, start.id, {
        maxDepth: 6,
        maxPaths: 10,
      });
      lines.push(
        `Static call paths from \`${name}\` in \`${startPath}\` (${calls.paths.length} shown${calls.truncated ? ", truncated" : ""}):`,
        "",
        ...calls.paths.map(
          (callPath, position) =>
            `${position + 1}. ${callPath.nodeIds.map((id) => `\`${index.nodesById.get(id)?.name ?? id}\``).join(" → ")} (${callPath.confidence})`,
        ),
      );
      if (calls.unresolved.length > 0)
        lines.push(
          "",
          `Unresolved calls on these paths: ${calls.unresolved
            .slice(0, 4)
            .map(
              (step) =>
                `\`${step.callee ?? "unknown"}\` at ${at(step.evidence[0])}`,
            )
            .join(", ")}.`,
        );
      if (calls.unsupported.length > 0)
        lines.push(
          "",
          `${calls.unsupported.length} call site(s) on these paths have shapes the analyzer does not expand (for example ${at(calls.unsupported[0]?.evidence[0])}). They are listed as diagnostics, not guessed.`,
        );
      lines.push("", `> ${calls.limitation}`);
    }
  }

  lines.push("", "### Circular dependency detection", "");
  const cycles = findDependencyCycles(graph.edges);
  if (cycles.length === 0) {
    lines.push("No module dependency cycles were found.");
  } else {
    lines.push(`${cycles.length} strongly connected group(s) found:`, "");
    for (const cycle of cycles.slice(0, 5))
      lines.push(
        `- ${[...cycle.nodeIds]
          .sort()
          .map((id) => label(graph, id))
          .join(", ")}`,
      );
    const first = cycles[0];
    if (first) {
      const nodes = graph.nodes.filter((node) =>
        first.nodeIds.includes(node.id),
      );
      const edgeIds = new Set(first.edgeIds);
      const edges = graph.edges.filter((edge) => edgeIds.has(edge.id));
      lines.push(
        "",
        "The first cycle as exported by InsideRepo's Mermaid exporter:",
        "",
        "```text",
        exportMermaid({
          title: "Dependency cycle",
          nodes: sortById(nodes),
          edges: sortById(edges),
        }).trim(),
        "```",
      );
    }
  }
  return lines.join("\n");
}

function sortById<T extends GraphNode | GraphEdge>(items: readonly T[]) {
  return [...items].sort((a, b) => a.id.localeCompare(b.id));
}

async function main() {
  if (!existsSync(cli))
    throw new Error("Build the CLI first with `pnpm build`.");
  const sections: string[] = [];
  let version = "";
  for (const demo of CASES) {
    if (offline && demo.target.startsWith("https://")) {
      process.stderr.write(`Skipping ${demo.title} (--offline)\n`);
      continue;
    }
    process.stderr.write(`Analyzing ${demo.title}…\n`);
    const { graph, stats } = await analyze(demo);
    version = graph.analysisVersion;
    sections.push(section(demo, graph, stats));
  }
  const document = [
    "<!-- Generated by `pnpm demos`. Do not edit by hand. -->",
    "",
    "# Reproducible demonstrations",
    "",
    `Every result on this page is real InsideRepo output (analysis version ${version}). \`pnpm demos\` runs the built CLI against each target, then passes the graph JSON to the same \`@insiderepo/graph\` queries the workspace uses for change impact, call paths, onboarding, and cycles. Re-run it after any analyzer change and review the diff.`,
    "",
    "Targets are an original demo repository in `examples/storefront`, a test fixture, and a pinned public release of Express that is imported through InsideRepo's bounded GitHub download. No target is installed, built, or executed. Use `pnpm demos --offline` to skip the network target.",
    "",
    "Screenshots of the same analyses in the workspace are in [`docs/media`](../media).",
    "",
    sections.join("\n\n"),
    "",
  ].join("\n");
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, document, "utf8");
  const prettier = createRequire(path.join(root, "package.json")).resolve(
    "prettier/bin/prettier.cjs",
  );
  await run(process.execPath, [prettier, "--write", output], { cwd: root });
  process.stderr.write(`Wrote ${path.relative(root, output)}\n`);
}

await main();
