import { access, realpath } from "node:fs/promises";
import path from "node:path";
import {
  RepositoryInputError,
  resolveRepositoryInput as resolveCoreRepositoryInput,
  type ResolvedRepository,
} from "@insiderepo/core";

export { RepositoryInputError } from "@insiderepo/core";
export type { ResolvedRepository } from "@insiderepo/core";

export async function resolveRepositoryInput(
  input: {
    repository?: string;
    demo?: boolean;
  },
  signal?: AbortSignal,
): Promise<ResolvedRepository> {
  if (!input.demo) {
    const repository = await resolveCoreRepositoryInput(
      input.repository ?? "",
      signal ? { signal } : {},
    );
    return repository.source === "local"
      ? ((await cliImportedRepository(repository.root)) ?? repository)
      : repository;
  }

  const configuredDemo = process.env.INSIDEREPO_DEMO_REPOSITORY;
  const root = configuredDemo
    ? await realpath(configuredDemo)
    : await realpath(
        path.join(
          await findWorkspaceRoot(process.cwd()),
          "tests/fixtures/demo-showcase",
        ),
      );
  return {
    root,
    displayName: "InsideRepo showcase · bundled demo",
    source: "demo",
  };
}

/**
 * The CLI downloads GitHub imports before starting this server and passes the
 * snapshot through the process environment, so request input cannot forge it.
 * The CLI owns the snapshot lifetime; this server never deletes it.
 */
async function cliImportedRepository(
  root: string,
): Promise<ResolvedRepository | undefined> {
  const configured = process.env.INSIDEREPO_IMPORTED_REPOSITORY;
  if (!configured) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(configured);
  } catch {
    return undefined;
  }
  if (
    typeof value !== "object" ||
    value === null ||
    !("root" in value) ||
    !("displayName" in value) ||
    typeof value.root !== "string" ||
    typeof value.displayName !== "string"
  )
    return undefined;
  try {
    if ((await realpath(value.root)) !== root) return undefined;
  } catch {
    return undefined;
  }
  return { root, displayName: value.displayName, source: "github" };
}

async function findWorkspaceRoot(start: string): Promise<string> {
  let current = path.resolve(start);
  while (true) {
    try {
      await access(path.join(current, "pnpm-workspace.yaml"));
      return current;
    } catch {
      const parent = path.dirname(current);
      if (parent === current)
        throw new RepositoryInputError(
          "The bundled demo repository is unavailable in this installation.",
          "not-found",
          500,
        );
      current = parent;
    }
  }
}
