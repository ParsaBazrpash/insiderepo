import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const cliRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workspaceRoot = path.resolve(cliRoot, "../..");
const temporaryDirectory = await mkdtemp(
  path.join(os.tmpdir(), "insiderepo-package-test-"),
);

try {
  await run(packageManager("pnpm"), ["--filter", "insiderepo", "build"], {
    cwd: workspaceRoot,
  });
  const packOutput = await run(
    packageManager("npm"),
    ["pack", "--ignore-scripts", "--json", "--pack-destination", temporaryDirectory],
    { cwd: cliRoot },
  );
  const packResult = JSON.parse(packOutput);
  if (!Array.isArray(packResult) || typeof packResult[0]?.filename !== "string")
    throw new Error("npm pack did not return a package filename.");
  const tarball = path.join(temporaryDirectory, packResult[0].filename);
  await run(
    packageManager("npm"),
    ["install", "--ignore-scripts", "--no-audit", "--no-fund", tarball],
    { cwd: temporaryDirectory },
  );
  const executable = path.join(
    temporaryDirectory,
    "node_modules/.bin",
    process.platform === "win32" ? "insiderepo.cmd" : "insiderepo",
  );
  const version = await run(executable, ["--version"], {
    cwd: temporaryDirectory,
  });
  if (version.trim() !== "0.1.0")
    throw new Error(`Installed CLI returned unexpected version: ${version.trim()}`);
  const graphPath = path.join(temporaryDirectory, "graph.json");
  await run(
    executable,
    [
      "analyze",
      path.join(workspaceRoot, "tests/fixtures/simple-typescript"),
      "--output",
      graphPath,
      "--stats",
    ],
    { cwd: temporaryDirectory },
  );
  const graph = JSON.parse(await readFile(graphPath, "utf8"));
  if (graph.schemaVersion !== "1.0.0" || graph.statistics?.analyzedFiles < 1)
    throw new Error("Installed CLI did not produce a valid graph.");
  process.stdout.write(`Verified local package ${path.basename(tarball)}\n`);
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}

function packageManager(name) {
  return process.platform === "win32" ? `${name}.cmd` : name;
}

async function run(command, arguments_, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, arguments_, {
      ...options,
      env: { ...process.env, CI: "true" },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += String(chunk)));
    child.stderr.on("data", (chunk) => (stderr += String(chunk)));
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) resolve(stdout);
      else
        reject(
          new Error(
            `${command} ${arguments_.join(" ")} failed (${code ?? signal ?? "unknown"}).\n${stderr}${stdout}`,
          ),
        );
    });
  });
}
