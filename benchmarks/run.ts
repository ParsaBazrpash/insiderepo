import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import {
  analyzeRepository,
  type AnalysisProgress,
} from "../packages/core/src/index";
import {
  compareArchitectures,
  exploreStaticCallPaths,
  findDependencyCycles,
  GraphIndex,
  GraphSearchIndex,
  inspectChangeImpact,
  buildOnboardingGuide,
  serializeGraph,
} from "../packages/graph/src/index";
import type { KnowledgeGraph } from "../packages/shared/src/index";
import {
  projectGraph,
  type GraphFilters,
  type GraphMode,
} from "../apps/web/lib/graph-view";
import {
  generateSyntheticRepository,
  SYNTHETIC_MODULES,
  type SyntheticSize,
} from "./generate";

type CaseResult = {
  name: string;
  root: string;
  sourceFiles: number;
  lines: number;
  nodes: number;
  edges: number;
  cycles: number;
  graphJsonBytes: number;
  timingsMs: Record<string, number>;
  memoryMb: {
    heapUsedAfterAnalysis: number;
    rssAfterAnalysis: number;
    maxRss: number;
  };
};

const RUNS = Number(process.env.BENCH_RUNS ?? 3);
const CASE_TIMEOUT_MS = Number(
  process.env.BENCH_CASE_TIMEOUT_MS ?? 15 * 60_000,
);
const FILTERS: GraphFilters = {
  confidence: new Set(["verified", "inferred", "unresolved"]),
  showExternal: true,
  showUnresolved: true,
  languages: new Set(["javascript", "typescript"]),
  detailLevel: 3,
  impactDepth: 6,
  callDepth: 6,
};
const SEARCH_QUERIES = [
  "module1",
  "fn42",
  "service",
  "route",
  "helper",
  "domain3",
  "index",
  "options",
  "zzz-no-match",
  "get /",
];

if (process.argv[2] === "--case") {
  const [name, root] = process.argv.slice(3);
  if (!name || !root) throw new Error("Usage: --case <name> <root>");
  const result = await measureCase(name, root);
  process.stdout.write(`${JSON.stringify(result)}\n`);
} else {
  await orchestrate();
}

async function orchestrate() {
  const only = process.argv.slice(2);
  const workspaceRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
    "..",
  );
  const benchRoot = path.join(os.tmpdir(), "insiderepo-bench");
  const cases: { name: string; root: string; note: string }[] = [];
  for (const size of Object.keys(SYNTHETIC_MODULES) as SyntheticSize[]) {
    const root = path.join(benchRoot, size);
    const written = await generateSyntheticRepository(root, size);
    cases.push({
      name: `synthetic-${size}`,
      root,
      note: `${written.files} generated files, ${(written.bytes / 1024 / 1024).toFixed(1)} MB`,
    });
  }
  cases.push({
    name: "real-insiderepo",
    root: workspaceRoot,
    note: "this repository (default exclusions skip node_modules, .next, dist)",
  });
  const nextDist = await findNextDist(workspaceRoot);
  if (nextDist)
    cases.push({
      name: "real-next-dist",
      root: nextDist,
      note: "compiled JavaScript of the installed next package (dist/)",
    });

  const selected = only.length
    ? cases.filter((item) => only.includes(item.name))
    : cases;
  const results: (CaseResult & { note: string; runs: number })[] = [];
  const failures: { name: string; note: string; error: string }[] = [];
  for (const item of selected) {
    const runs: CaseResult[] = [];
    try {
      for (let run = 0; run < RUNS; run += 1) {
        process.stderr.write(`${item.name} run ${run + 1}/${RUNS}…\n`);
        runs.push(await runChild(item.name, item.root));
      }
      results.push({ ...median(runs), note: item.note, runs: RUNS });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`${item.name} failed: ${message}\n`);
      failures.push({ name: item.name, note: item.note, error: message });
    }
  }
  const environment = {
    node: process.version,
    platform: `${os.platform()} ${os.release()} ${os.arch()}`,
    cpu: os.cpus()[0]?.model ?? "unknown",
    cpus: os.cpus().length,
    memoryGb: Math.round(os.totalmem() / 1024 ** 3),
    runsPerCase: RUNS,
    caseTimeoutMs: CASE_TIMEOUT_MS,
    statistic:
      "median per metric across runs, each run in a fresh Node process",
  };
  const outputDirectory = path.join(workspaceRoot, "benchmarks", "results");
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(
    path.join(outputDirectory, "latest.json"),
    `${JSON.stringify({ environment, results, failures }, null, 2)}\n`,
  );
  printTable(results);
  for (const failure of failures)
    process.stdout.write(`\n## ${failure.name} — FAILED: ${failure.error}\n`);
  if (failures.length > 0) process.exitCode = 1;
  process.stderr.write(`Environment: ${JSON.stringify(environment)}\n`);
}

async function measureCase(name: string, root: string): Promise<CaseResult> {
  const timings: Record<string, number> = {};
  const phaseStarts = new Map<AnalysisProgress["phase"], number>();
  const start = performance.now();
  const graph = await analyzeRepository(root, {
    onProgress: (progress) => {
      if (!phaseStarts.has(progress.phase))
        phaseStarts.set(progress.phase, performance.now());
    },
  });
  const end = performance.now();
  timings.analysisTotal = end - start;
  const phases: AnalysisProgress["phase"][] = [
    "scanning",
    "detecting",
    "parsing",
    "resolving",
    "building",
    "complete",
  ];
  for (let index = 0; index < phases.length - 1; index += 1) {
    const phase = phases[index];
    const from = phase ? phaseStarts.get(phase) : undefined;
    const nextPhase = phases
      .slice(index + 1)
      .find((candidate) => phaseStarts.has(candidate));
    const to = nextPhase ? phaseStarts.get(nextPhase) : end;
    if (phase && from !== undefined && to !== undefined)
      timings[`phase.${phase}`] = to - from;
  }
  const memory = process.memoryUsage();

  timings.graphIndex = time(() => new GraphIndex(graph));
  let cycleCount = 0;
  timings.dependencyCycles = time(() => {
    cycleCount = findDependencyCycles(graph.edges).length;
  });
  let searchIndex: GraphSearchIndex | undefined;
  timings.searchIndexBuild = time(() => {
    searchIndex = new GraphSearchIndex(graph);
  });
  const searchTimes = SEARCH_QUERIES.map((query) =>
    time(() => searchIndex?.search(query, { limit: 30 })),
  );
  timings.searchQueryMean =
    searchTimes.reduce((sum, value) => sum + value, 0) / searchTimes.length;
  timings.searchQueryMax = Math.max(...searchTimes);

  const hub = mostDependedModule(graph);
  const modes: GraphMode[] = [
    "architecture",
    "files",
    "modules",
    "functions",
    "api",
    "cycles",
    "impact",
    "paths",
  ];
  for (const mode of modes)
    timings[`projection.${mode}`] = time(() =>
      projectGraph(graph, mode, FILTERS, {
        ...(mode === "impact" || mode === "paths"
          ? { selectedNodeId: hub }
          : {}),
        expandedGroups: new Set(),
      }),
    );
  timings.projectionQueryFiles = time(() =>
    projectGraph(graph, "files", FILTERS, { query: "module1" }),
  );
  timings.changeImpact = time(() =>
    inspectChangeImpact(graph, hub, { maxDepth: 6, maxResults: 300 }),
  );
  const caller =
    graph.nodes.find((node) => node.kind === "function")?.id ?? hub;
  timings.callPaths = time(() =>
    exploreStaticCallPaths(graph, caller, { maxDepth: 6, maxPaths: 25 }),
  );
  timings.onboardingGuide = time(() => buildOnboardingGuide(graph));
  const modified = mutateGraph(graph);
  timings.compareArchitectures = time(() =>
    compareArchitectures(graph, modified, {
      baseLabel: "base",
      headLabel: "head",
    }),
  );
  let json = "";
  timings.serializeGraph = time(() => {
    json = serializeGraph(graph, 0);
  });

  return {
    name,
    root,
    sourceFiles: graph.statistics.analyzedFiles,
    lines: graph.statistics.lines,
    nodes: graph.nodes.length,
    edges: graph.edges.length,
    cycles: cycleCount,
    graphJsonBytes: Buffer.byteLength(json),
    timingsMs: Object.fromEntries(
      Object.entries(timings).map(([key, value]) => [key, round(value)]),
    ),
    memoryMb: {
      heapUsedAfterAnalysis: round(memory.heapUsed / 1024 / 1024),
      rssAfterAnalysis: round(memory.rss / 1024 / 1024),
      maxRss: round(process.resourceUsage().maxRSS / 1024),
    },
  };
}

function mostDependedModule(graph: KnowledgeGraph): string {
  const counts = new Map<string, number>();
  for (const edge of graph.edges)
    if (edge.kind === "imports" && edge.target.startsWith("module:"))
      counts.set(edge.target, (counts.get(edge.target) ?? 0) + 1);
  let best =
    graph.nodes.find((node) => node.kind === "module")?.id ?? "repository:root";
  let bestCount = -1;
  for (const [id, count] of counts)
    if (count > bestCount || (count === bestCount && id < best)) {
      best = id;
      bestCount = count;
    }
  return best;
}

/** Removes every 50th module edge and adds a synthetic file so comparison has real work. */
function mutateGraph(graph: KnowledgeGraph): KnowledgeGraph {
  return {
    ...graph,
    nodes: [
      ...graph.nodes,
      {
        id: "file:bench/added.ts",
        kind: "file",
        name: "added.ts",
        path: "bench/added.ts",
      },
    ],
    edges: graph.edges.filter((_, index) => index % 50 !== 0),
  };
}

function runChild(name: string, root: string): Promise<CaseResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        "--max-old-space-size=8192",
        fileURLToPath(import.meta.url),
        "--case",
        name,
        root,
      ],
      { stdio: ["ignore", "pipe", "inherit"] },
    );
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(
        new Error(`${name} exceeded the ${CASE_TIMEOUT_MS} ms case timeout`),
      );
    }, CASE_TIMEOUT_MS);
    let output = "";
    child.stdout.on("data", (chunk: Buffer) => {
      output += chunk.toString("utf8");
    });
    child.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(`${name} exited with ${code}`));
        return;
      }
      const parsed: unknown = JSON.parse(
        output.trim().split("\n").at(-1) ?? "{}",
      );
      if (isCaseResult(parsed)) resolve(parsed);
      else reject(new Error(`${name} produced malformed benchmark output`));
    });
  });
}

function isCaseResult(value: unknown): value is CaseResult {
  if (
    typeof value !== "object" ||
    value === null ||
    !("name" in value && typeof value.name === "string") ||
    !("root" in value && typeof value.root === "string") ||
    !("timingsMs" in value && isNumberRecord(value.timingsMs)) ||
    !("memoryMb" in value)
  )
    return false;
  const memory = value.memoryMb;
  const numbers = [
    "sourceFiles",
    "lines",
    "nodes",
    "edges",
    "cycles",
    "graphJsonBytes",
  ];
  return (
    isNumberRecord(memory) &&
    ["heapUsedAfterAnalysis", "rssAfterAnalysis", "maxRss"].every(
      (key) => key in memory,
    ) &&
    numbers.every(
      (key) =>
        typeof Object.getOwnPropertyDescriptor(value, key)?.value === "number",
    )
  );
}

function isNumberRecord(value: unknown): value is Record<string, number> {
  return (
    typeof value === "object" &&
    value !== null &&
    Object.values(value).every((item) => typeof item === "number")
  );
}

function median(runs: readonly CaseResult[]): CaseResult {
  const first = runs[0];
  if (!first) throw new Error("No benchmark runs.");
  const pick = (values: number[]) => {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)] ?? 0;
  };
  return {
    ...first,
    timingsMs: Object.fromEntries(
      Object.keys(first.timingsMs).map((key) => [
        key,
        pick(runs.map((run) => run.timingsMs[key] ?? 0)),
      ]),
    ),
    memoryMb: {
      heapUsedAfterAnalysis: pick(
        runs.map((run) => run.memoryMb.heapUsedAfterAnalysis),
      ),
      rssAfterAnalysis: pick(runs.map((run) => run.memoryMb.rssAfterAnalysis)),
      maxRss: pick(runs.map((run) => run.memoryMb.maxRss)),
    },
  };
}

function printTable(results: readonly (CaseResult & { note: string })[]) {
  for (const result of results) {
    process.stdout.write(
      `\n## ${result.name} — ${result.note}\n` +
        `files ${result.sourceFiles}, lines ${result.lines}, nodes ${result.nodes}, edges ${result.edges}, cycles ${result.cycles}, graph JSON ${(result.graphJsonBytes / 1024 / 1024).toFixed(1)} MB\n` +
        `memory MB: ${JSON.stringify(result.memoryMb)}\n`,
    );
    for (const [key, value] of Object.entries(result.timingsMs))
      process.stdout.write(
        `  ${key.padEnd(26)} ${value.toFixed(1).padStart(10)} ms\n`,
      );
  }
}

async function findNextDist(
  workspaceRoot: string,
): Promise<string | undefined> {
  const { realpath } = await import("node:fs/promises");
  try {
    return path.join(
      await realpath(path.join(workspaceRoot, "apps/web/node_modules/next")),
      "dist",
    );
  } catch {
    return undefined;
  }
}

function time(action: () => unknown): number {
  const start = performance.now();
  action();
  return performance.now() - start;
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}
