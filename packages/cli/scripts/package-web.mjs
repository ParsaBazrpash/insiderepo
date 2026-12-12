import { access, cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const cliRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const workspaceRoot = path.resolve(cliRoot, "../..");
const webRoot = path.join(workspaceRoot, "apps/web");
const standaloneRoot = path.join(webRoot, ".next/standalone");
const destination = path.join(cliRoot, "dist/app");

await access(path.join(standaloneRoot, "apps/web/server.js"));
await rm(destination, { recursive: true, force: true });
await mkdir(destination, { recursive: true });
await cp(standaloneRoot, destination, { recursive: true, dereference: true });
await cp(
  path.join(webRoot, ".next/static"),
  path.join(destination, "apps/web/.next/static"),
  { recursive: true, dereference: true },
);
await cp(
  path.join(workspaceRoot, "tests/fixtures/demo-showcase"),
  path.join(cliRoot, "dist/demo"),
  { recursive: true, dereference: true },
);

try {
  await access(path.join(webRoot, "public"));
  await cp(
    path.join(webRoot, "public"),
    path.join(destination, "apps/web/public"),
    {
      recursive: true,
      dereference: true,
    },
  );
} catch {
  // The application currently has no public directory.
}
