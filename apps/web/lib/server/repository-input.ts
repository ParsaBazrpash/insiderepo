import { access, realpath } from "node:fs/promises";
import path from "node:path";
import {
  RepositoryInputError,
  resolveRepositoryInput as resolveCoreRepositoryInput,
  type ResolvedRepository,
} from "@insiderepo/core";

export { RepositoryInputError } from "@insiderepo/core";
export type { ResolvedRepository } from "@insiderepo/core";

export async function resolveRepositoryInput(input: {
  repository?: string;
  demo?: boolean;
}): Promise<ResolvedRepository> {
  if (!input.demo) return resolveCoreRepositoryInput(input.repository ?? "");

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
