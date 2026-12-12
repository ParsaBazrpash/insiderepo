import {
  compareRepositoryRevisions,
  RevisionCompareError,
} from "@insiderepo/core";
import {
  RepositoryInputError,
  resolveRepositoryInput,
} from "../../../lib/server/repository-input";
import {
  isTrustedLocalRequest,
  untrustedRequestResponse,
} from "../../../lib/server/request-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CompareRequest = { repository?: string; base?: string; head?: string };

export async function POST(request: Request): Promise<Response> {
  if (!isTrustedLocalRequest(request))
    return untrustedRequestResponse("Revision comparison");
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
  // Reject remote input before resolving it so a GitHub URL is never
  // downloaded only to be refused.
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(input.repository.trim()))
    return Response.json(
      {
        message:
          "Architecture comparison requires a local Git working tree. Downloaded snapshots do not include Git history.",
      },
      { status: 400 },
    );
  try {
    const repository = await resolveRepositoryInput(
      { repository: input.repository },
      request.signal,
    );
    if (repository.source !== "local") {
      await repository.cleanup?.();
      return Response.json(
        {
          message:
            "Architecture comparison requires a local Git working tree. Downloaded snapshots do not include Git history.",
        },
        { status: 400 },
      );
    }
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
