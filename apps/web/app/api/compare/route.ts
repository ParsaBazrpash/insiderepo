import {
  compareRepositoryRevisions,
  RevisionCompareError,
} from "@insiderepo/core";
import {
  RepositoryInputError,
  resolveRepositoryInput,
} from "../../../lib/server/repository-input";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CompareRequest = { repository?: string; base?: string; head?: string };

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request))
    return Response.json(
      { message: "Cross-origin comparison is not allowed." },
      { status: 403 },
    );
  let input: CompareRequest;
  try {
    const value: unknown = await request.json();
    input = parseInput(value);
  } catch {
    return Response.json(
      { message: "Invalid comparison request." },
      { status: 400 },
    );
  }
  if (!input.repository || !input.base || !input.head)
    return Response.json(
      { message: "Choose a local repository and two Git revisions." },
      { status: 400 },
    );
  try {
    const repository = await resolveRepositoryInput({
      repository: input.repository,
    });
    if (repository.source !== "local")
      return Response.json(
        {
          message:
            "Architecture comparison requires a local Git working tree. Downloaded snapshots do not include Git history.",
        },
        { status: 400 },
      );
    const comparison = await compareRepositoryRevisions(
      repository.root,
      input.base,
      input.head,
      { signal: request.signal },
    );
    return Response.json(comparison, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const status =
      error instanceof RevisionCompareError ||
      error instanceof RepositoryInputError
        ? error.status
        : 500;
    return Response.json(
      {
        message:
          error instanceof Error
            ? error.message
            : "Revision comparison failed.",
      },
      { status },
    );
  }
}

function parseInput(value: unknown): CompareRequest {
  if (typeof value !== "object" || value === null)
    throw new Error("Expected an object.");
  const repository = "repository" in value ? value.repository : undefined;
  const base = "base" in value ? value.base : undefined;
  const head = "head" in value ? value.head : undefined;
  if (
    (repository !== undefined && typeof repository !== "string") ||
    (base !== undefined && typeof base !== "string") ||
    (head !== undefined && typeof head !== "string")
  )
    throw new Error("Invalid comparison request.");
  return {
    ...(typeof repository === "string" ? { repository } : {}),
    ...(typeof base === "string" ? { base } : {}),
    ...(typeof head === "string" ? { head } : {}),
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
