import {
  access,
  cp,
  lstat,
  mkdir,
  readdir,
  readFile,
  realpath,
  rm,
} from "node:fs/promises";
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

// Native, platform-specific image tooling. The UI does not use next/image and
// sets images.unoptimized, so shipping one platform's binaries would only
// make the tarball larger and platform-dependent.
const EXCLUDED_PACKAGES = [/^sharp$/, /^@img\//];

await access(path.join(standaloneRoot, "apps/web/server.js"));
await rm(destination, { recursive: true, force: true });
await mkdir(destination, { recursive: true });

// npm pack does not preserve symlinks and pnpm's isolated layout depends on
// them, so application files are copied without node_modules and runtime
// packages are hoisted into one flat node_modules directory.
await cp(standaloneRoot, destination, {
  recursive: true,
  dereference: true,
  filter: (source) => !source.split(path.sep).includes("node_modules"),
});
await hoistPackages(
  path.join(standaloneRoot, "node_modules/.pnpm"),
  path.join(destination, "node_modules"),
);

await cp(
  path.join(webRoot, ".next/static"),
  path.join(destination, "apps/web/.next/static"),
  { recursive: true, dereference: true },
);
await rm(path.join(cliRoot, "dist/demo"), { recursive: true, force: true });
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
    { recursive: true, dereference: true },
  );
} catch {
  // The application currently has no public directory.
}

async function hoistPackages(storeRoot, target) {
  const selected = new Map();
  for (const storeEntry of await readdir(storeRoot)) {
    const modules = path.join(storeRoot, storeEntry, "node_modules");
    for (const name of await packageNames(modules)) {
      if (EXCLUDED_PACKAGES.some((pattern) => pattern.test(name))) continue;
      let source;
      try {
        source = await realpath(path.join(modules, name));
      } catch {
        continue; // Dependency links the tracer did not include.
      }
      if (!source.startsWith(storeRoot + path.sep)) continue;
      const existing = selected.get(name);
      if (existing && existing !== source) {
        const [a, b] = await Promise.all([
          packageVersion(existing),
          packageVersion(source),
        ]);
        if (a !== b)
          throw new Error(
            `Cannot hoist ${name}: versions ${a} and ${b} are both required.`,
          );
        continue;
      }
      selected.set(name, source);
    }
  }
  for (const [name, source] of selected)
    await cp(source, path.join(target, name), {
      recursive: true,
      dereference: true,
    });
  if (!selected.has("next"))
    throw new Error("The standalone build does not include Next.js.");
}

async function packageNames(modules) {
  let entries;
  try {
    entries = await readdir(modules);
  } catch {
    return [];
  }
  const names = [];
  for (const entry of entries) {
    if (entry.startsWith(".")) continue;
    if (entry.startsWith("@")) {
      const scope = path.join(modules, entry);
      if (!(await lstat(scope)).isDirectory()) continue;
      for (const scoped of await readdir(scope))
        names.push(`${entry}/${scoped}`);
    } else names.push(entry);
  }
  return names;
}

async function packageVersion(directory) {
  const metadata = JSON.parse(
    await readFile(path.join(directory, "package.json"), "utf8"),
  );
  return String(metadata.version);
}
