import { readFile } from "node:fs/promises";
import path from "node:path";
import { analyzeRepository, type AnalysisProgress } from "@insiderepo/core";
import type { KnowledgeGraph } from "@insiderepo/shared";
import {
  RepositoryInputError,
  resolveRepositoryInput,
} from "../../../lib/server/repository-input";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AnalyzeRequest = {
  repository?: string;
  demo?: boolean;
  exclusions?: readonly string[];
};
type StreamMessage =
  | { type: "progress"; progress: AnalysisProgress }
  | {
      type: "result";
      graph: KnowledgeGraph;
      sources: Readonly<Record<string, string>>;
      sourceLimitReached: boolean;
      inputSource: "demo" | "local" | "github";
    }
  | { type: "error"; message: string; status: number };

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request))
    return Response.json(
      { message: "Cross-origin analysis is not allowed." },
      { status: 403 },
    );
  let input: AnalyzeRequest;
  try {
    const value: unknown = await request.json();
    input = parseInput(value);
  } catch {
    return Response.json(
      { message: "Invalid analysis request." },
      { status: 400 },
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (message: StreamMessage) =>
        controller.enqueue(encoder.encode(`${JSON.stringify(message)}\n`));
      void runAnalysis(input, send, request.signal)
        .catch((error: unknown) => {
          if (request.signal.aborted) return;
          const status =
            error instanceof RepositoryInputError ? error.status : 500;
          send({ type: "error", message: errorMessage(error), status });
        })
        .finally(() => {
          try {
            controller.close();
          } catch {
            // The browser may already have canceled the response stream.
          }
        });
    },
  });
  return new Response(stream, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function runAnalysis(
  input: AnalyzeRequest,
  send: (message: StreamMessage) => void,
  signal: AbortSignal,
) {
  const repository = await resolveRepositoryInput(input);
  try {
    const graph = await analyzeRepository(repository.root, {
      exclusions: input.exclusions,
      signal,
      onProgress: (progress) => send({ type: "progress", progress }),
    });
    const { sources, limitReached } = await readGraphSources(
      repository.root,
      graph,
    );
    send({
      type: "result",
      graph: {
        ...graph,
        repository: { ...graph.repository, root: repository.displayName },
      },
      sources,
      sourceLimitReached: limitReached,
      inputSource: repository.source,
    });
  } finally {
    await repository.cleanup?.();
  }
}

async function readGraphSources(root: string, graph: KnowledgeGraph) {
  const sources: Record<string, string> = {};
  let totalBytes = 0;
  let limitReached = false;
  const files = graph.nodes
    .filter(
      (node) =>
        node.kind === "file" && node.language && node.path !== undefined,
    )
    .sort((a, b) => (a.path ?? "").localeCompare(b.path ?? ""));
  for (const file of files) {
    if (!file.path || Object.keys(sources).length >= 200) {
      limitReached = true;
      break;
    }
    const absolute = path.resolve(root, file.path);
    const relative = path.relative(root, absolute);
    if (relative.startsWith("..") || path.isAbsolute(relative)) continue;
    try {
      const content = await readFile(absolute, "utf8");
      const clipped = content.slice(0, 160_000);
      const size = Buffer.byteLength(clipped);
      if (totalBytes + size > 2_500_000) {
        limitReached = true;
        break;
      }
      totalBytes += size;
      sources[file.path] = clipped;
      if (clipped.length !== content.length) limitReached = true;
    } catch {
      // Scanner diagnostics already report unreadable source files.
    }
  }
  return { sources, limitReached };
}

function parseInput(value: unknown): AnalyzeRequest {
  if (typeof value !== "object" || value === null)
    throw new Error("Expected an object.");
  const repository = "repository" in value ? value.repository : undefined;
  const demo = "demo" in value ? value.demo : undefined;
  const exclusions = "exclusions" in value ? value.exclusions : undefined;
  if (repository !== undefined && typeof repository !== "string")
    throw new Error("Invalid repository.");
  if (demo !== undefined && typeof demo !== "boolean")
    throw new Error("Invalid demo flag.");
  let parsedExclusions: string[] | undefined;
  if (exclusions !== undefined) {
    if (!Array.isArray(exclusions) || exclusions.length > 100)
      throw new Error("Invalid exclusion rules.");
    parsedExclusions = [];
    for (const rule of exclusions) {
      if (typeof rule !== "string" || rule.length === 0 || rule.length > 500)
        throw new Error("Invalid exclusion rules.");
      parsedExclusions.push(rule);
    }
  }
  return {
    ...(repository ? { repository } : {}),
    ...(demo ? { demo } : {}),
    ...(parsedExclusions ? { exclusions: parsedExclusions } : {}),
  };
}

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0];
  const expectedHost =
    forwardedHost?.trim() ||
    request.headers.get("host") ||
    new URL(request.url).host;
  try {
    return new URL(origin).host === expectedHost;
  } catch {
    return false;
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Analysis failed unexpectedly.";
}
