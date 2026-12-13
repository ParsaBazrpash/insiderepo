import { Buffer } from "node:buffer";
import { access, mkdtemp, readFile, rm } from "node:fs/promises";
import { setTimeout } from "node:timers";
import { connect, createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const cliRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const workspaceRoot = path.resolve(cliRoot, "../..");
const fixtures = path.join(workspaceRoot, "tests/fixtures");
const expectedVersion = JSON.parse(
  await readFile(path.join(cliRoot, "package.json"), "utf8"),
).version;
const skipBuild = process.argv.includes("--skip-build");
const temporaryDirectory = await mkdtemp(
  path.join(os.tmpdir(), "insiderepo-package-test-"),
);
const npmCache = path.join(temporaryDirectory, "npm-cache");

try {
  if (!skipBuild)
    await run(packageManager("pnpm"), ["--filter", "insiderepo", "build"], {
      cwd: workspaceRoot,
    });
  const packOutput = await run(
    packageManager("npm"),
    [
      "pack",
      "--ignore-scripts",
      "--json",
      "--pack-destination",
      temporaryDirectory,
      "--cache",
      npmCache,
    ],
    { cwd: cliRoot },
  );
  const packResult = JSON.parse(packOutput);
  if (!Array.isArray(packResult) || typeof packResult[0]?.filename !== "string")
    throw new Error("npm pack did not return a package filename.");
  assertPackageContents(packResult[0].files);
  const tarball = path.join(temporaryDirectory, packResult[0].filename);
  await run(
    packageManager("npm"),
    [
      "install",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "--cache",
      npmCache,
      tarball,
    ],
    { cwd: temporaryDirectory },
  );
  const executable = path.join(
    temporaryDirectory,
    "node_modules/.bin",
    process.platform === "win32" ? "insiderepo.cmd" : "insiderepo",
  );
  const cli = (arguments_, options = {}) =>
    run(executable, arguments_, { cwd: temporaryDirectory, ...options });

  const version = await cli(["--version"]);
  if (version.trim() !== expectedVersion)
    throw new Error(
      `Installed CLI returned unexpected version: ${version.trim()}`,
    );
  const help = await cli(["--help"]);
  for (const flag of ["--port", "--no-open", "--exclude", "--stats", "export"])
    if (!help.includes(flag))
      throw new Error(`Help output is missing ${flag}.`);
  step("version and help");

  const graphPath = path.join(temporaryDirectory, "graph.json");
  await cli([
    "export",
    path.join(fixtures, "simple-typescript"),
    "--output",
    graphPath,
    "--stats",
    "--exclude",
    "generated/",
  ]);
  const graph = JSON.parse(await readFile(graphPath, "utf8"));
  if (graph.schemaVersion !== "1.0.0" || graph.statistics?.analyzedFiles < 1)
    throw new Error("Installed CLI did not produce a valid graph.");
  for (const fixture of [
    "express-api",
    "monorepo",
    "next-app",
    "malformed-source",
  ]) {
    const output = await cli(["analyze", path.join(fixtures, fixture)]);
    if (JSON.parse(output).schemaVersion !== "1.0.0")
      throw new Error(`Installed CLI did not analyze ${fixture}.`);
  }
  step("analysis and export on fixtures");

  await expectFailure(
    cli(["analyze", path.join(temporaryDirectory, "missing-repository")]),
    "local repository path does not exist",
  );
  await expectFailure(
    cli(["analyze", "https://github.com/owner/repository/tree/main"]),
    "Only canonical https://github.com/owner/repository URLs",
  );
  await expectFailure(cli(["export", "."]), "required option");
  await expectFailure(cli(["open", ".", "--port", "70000"]), "port must be");
  step("invalid paths, URLs, and options");

  const occupied = await listen(0);
  if (occupied) {
    await expectFailure(
      cli([
        "open",
        path.join(fixtures, "simple-typescript"),
        "--no-open",
        "--port",
        String(occupied.port),
      ]),
      `Port ${occupied.port} is already in use`,
    );
    await new Promise((resolve) => occupied.server.close(resolve));
    step("occupied explicit port");
  }

  await verifyInteractiveLaunch(executable);
  step("interactive launch, loopback guard, and clean shutdown");

  await run(
    packageManager("npm"),
    [
      "uninstall",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "--cache",
      npmCache,
      "insiderepo",
    ],
    { cwd: temporaryDirectory },
  );
  try {
    await access(executable);
    throw new Error("npm uninstall left the insiderepo executable installed.");
  } catch (error) {
    if (error instanceof Error && error.message.includes("left the"))
      throw error;
  }
  step("clean uninstall");

  process.stdout.write(`Verified local package ${path.basename(tarball)}\n`);
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}

async function verifyInteractiveLaunch(executable) {
  const free = await listen(0);
  if (!free) return;
  const port = free.port;
  await new Promise((resolve) => free.server.close(resolve));
  const child = spawn(
    executable,
    [
      "open",
      path.join(fixtures, "demo-showcase"),
      "--no-open",
      "--port",
      String(port),
      "--stats",
    ],
    {
      cwd: temporaryDirectory,
      env: { ...process.env, CI: "true" },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    },
  );
  let stderr = "";
  child.stderr.on("data", (chunk) => (stderr += String(chunk)));
  const exited = new Promise((resolve) =>
    child.once("exit", (code, signal) => resolve({ code, signal })),
  );
  try {
    const deadline = Date.now() + 60_000;
    while (!stderr.includes("Press Ctrl+C to stop.")) {
      if (Date.now() > deadline)
        throw new Error(`Interactive launch timed out.\n${stderr}`);
      if (child.exitCode !== null)
        throw new Error(`Interactive launch exited early.\n${stderr}`);
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    if (!stderr.includes("Analysis statistics"))
      throw new Error(
        `Interactive launch did not print statistics.\n${stderr}`,
      );
    const workspace = /Workspace: (\S+)/.exec(stderr)?.[1];
    if (
      !workspace?.startsWith(`http://127.0.0.1:${port}/workspace?repository=`)
    )
      throw new Error(`Unexpected workspace URL: ${workspace}`);
    const page = await globalThis.fetch(workspace);
    if (!page.ok) throw new Error(`Workspace page returned ${page.status}.`);

    const body = JSON.stringify({
      repository: path.join(fixtures, "demo-showcase"),
    });
    const trusted = await globalThis.fetch(
      `http://127.0.0.1:${port}/api/analyze`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: `http://127.0.0.1:${port}`,
        },
        body,
      },
    );
    const stream = await trusted.text();
    if (!trusted.ok || !stream.includes('"type":"result"'))
      throw new Error(`Local analysis API failed (${trusted.status}).`);
    const rebinding = await rawRequest(port, "evil.test", body);
    if (!rebinding.startsWith("HTTP/1.1 403"))
      throw new Error(
        `Non-loopback Host header was not rejected:\n${rebinding.slice(0, 200)}`,
      );
  } finally {
    if (child.exitCode === null) child.kill("SIGINT");
  }
  const result = await Promise.race([
    exited,
    new Promise((resolve) => setTimeout(() => resolve(undefined), 15_000)),
  ]);
  if (!result) {
    child.kill("SIGKILL");
    throw new Error("Interactive launch did not stop after SIGINT.");
  }
  const cleanWindowsInterrupt =
    process.platform === "win32" &&
    result.code === null &&
    result.signal === "SIGINT";
  if (result.code !== 0 && !cleanWindowsInterrupt)
    throw new Error(
      `Interactive launch exited with ${result.code ?? result.signal}.\n${stderr}`,
    );
  const released = await listen(port);
  if (!released)
    throw new Error(`Port ${port} was not released after shutdown.`);
  await new Promise((resolve) => released.server.close(resolve));
}

function rawRequest(port, host, body) {
  return new Promise((resolve, reject) => {
    const socket = connect(port, "127.0.0.1");
    let response = "";
    socket.on("data", (chunk) => (response += String(chunk)));
    socket.on("end", () => resolve(response));
    socket.on("error", reject);
    socket.write(
      [
        "POST /api/analyze HTTP/1.1",
        `Host: ${host}:${port}`,
        `Origin: http://${host}:${port}`,
        "Content-Type: application/json",
        `Content-Length: ${Buffer.byteLength(body)}`,
        "Connection: close",
        "",
        body,
      ].join("\r\n"),
    );
  });
}

function assertPackageContents(files) {
  if (!Array.isArray(files)) throw new Error("npm pack did not list files.");
  const paths = files.map((file) => file.path);
  for (const required of [
    "package.json",
    "README.md",
    "LICENSE",
    "THIRD_PARTY_NOTICES.md",
    "dist/index.js",
    "dist/app/apps/web/server.js",
  ])
    if (!paths.includes(required))
      throw new Error(`Package is missing ${required}.`);
  const forbidden = paths.filter(
    (file) =>
      /(^|\/)\.env(\.|$)/.test(file) ||
      file.startsWith("src/") ||
      file.endsWith(".test.ts") ||
      file.includes("/.next/cache/") ||
      file.endsWith(".map") ||
      file.endsWith(".d.ts") ||
      /(^|\/)(__tests__|tests?)(\/|$)/i.test(file),
  );
  if (forbidden.length > 0)
    throw new Error(
      `Package contains unexpected files:\n${forbidden.join("\n")}`,
    );
}

async function expectFailure(promise, expectedMessage) {
  try {
    await promise;
  } catch (error) {
    if (!(error instanceof Error) || !error.message.includes(expectedMessage))
      throw new Error(
        `Expected failure containing "${expectedMessage}", received:\n${error}`,
      );
    if (!/failed \(1\)/.test(error.message))
      throw new Error(`Expected exit code 1:\n${error.message}`);
    return;
  }
  throw new Error(`Expected command to fail with "${expectedMessage}".`);
}

function listen(port) {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", (error) => {
      if (error.code === "EADDRINUSE" || error.code === "EPERM")
        resolve(undefined);
      else reject(error);
    });
    server.listen(port, "127.0.0.1", () => {
      const address = server.address();
      resolve({
        server,
        port: typeof address === "object" && address ? address.port : port,
      });
    });
  });
}

function step(name) {
  process.stdout.write(`✓ ${name}\n`);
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
      shell: process.platform === "win32",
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
