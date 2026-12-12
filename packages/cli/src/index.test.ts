import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { createServer, type Server } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RepositoryInputError } from "@insiderepo/core";
import { afterEach, describe, expect, it } from "vitest";
import {
  createProgram,
  isCancellation,
  parsePort,
  parseTimeout,
} from "./index";
import { createProgressReporter } from "./progress";
import { runAnalysisCommand, type CommandContext } from "./workflow";
import {
  browserCommand,
  PortInUseError,
  selectPort,
  startLocalServer,
  workspaceUrl,
} from "./workspace-server";

const fixtures = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../tests/fixtures",
);
const temporaryDirectories: string[] = [];
const servers: Server[] = [];

afterEach(async () => {
  process.exitCode = undefined;
  await Promise.all(
    servers
      .splice(0)
      .map(
        (server) =>
          new Promise<void>((resolve) => server.close(() => resolve())),
      ),
  );
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

function captureContext(overrides: Partial<CommandContext> = {}) {
  let stdout = "";
  let stderr = "";
  const context: CommandContext = {
    stdout: { write: (text: string) => (stdout += text) },
    stderr: { write: (text: string) => (stderr += text) },
    ...overrides,
  };
  return {
    context,
    output: () => ({ stdout, stderr }),
  };
}

async function occupyPort(): Promise<number | undefined> {
  const server = createServer();
  const listening = await new Promise<boolean>((resolve, reject) => {
    server.once("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "EPERM") resolve(false);
      else reject(error);
    });
    server.listen(0, "127.0.0.1", () => resolve(true));
  });
  if (!listening) return undefined;
  servers.push(server);
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Expected a TCP port.");
  return address.port;
}

describe("CLI command surface", () => {
  it("exposes the documented commands", () => {
    const commands = createProgram()
      .commands.filter((command) => command.name() !== "detect")
      .map((command) => command.name());
    expect(commands).toEqual(["open", "analyze", "export"]);
  });

  it("documents defaults and examples in help", () => {
    const help = createProgram().helpInformation().replace(/\s+/g, " ");
    expect(help).toContain("--no-open");
    expect(help).toContain("--port <port>");
    expect(help).toContain("next free port");
    expect(help).toContain("--exclude <pattern>");
    expect(help).toContain("--stats");
    expect(help).toContain("(default: 30)");
    expect(help).not.toContain("(default: [])");
  });

  it("parses default options into a real import timeout and port", async () => {
    const received: Record<string, unknown>[] = [];
    const program = createProgram();
    program.exitOverride();
    const open = program.commands.find((command) => command.name() === "open");
    open?.action((_repository: string, options: Record<string, unknown>) => {
      received.push(options);
    });
    await program.parseAsync(["node", "insiderepo", "open", "."]);
    expect(received[0]).toMatchObject({
      port: 3000,
      timeout: 30_000,
      open: true,
    });
  });

  it("validates ports and timeouts", () => {
    expect(parsePort("4312")).toBe(4312);
    expect(() => parsePort("0")).toThrow(/1 to 65535/);
    expect(() => parsePort("3000.5")).toThrow(/1 to 65535/);
    expect(() => parsePort("1e3")).toThrow(/1 to 65535/);
    expect(parseTimeout("2.5")).toBe(2500);
    expect(() => parseTimeout("601")).toThrow(/at most 600/);
  });

  it("treats only interrupts as cancellation", () => {
    expect(
      isCancellation(new DOMException("Operation interrupted", "AbortError")),
    ).toBe(true);
    expect(
      isCancellation(new RepositoryInputError("canceled", "canceled", 499)),
    ).toBe(true);
    expect(
      isCancellation(new RepositoryInputError("timed out", "timeout", 504)),
    ).toBe(false);
  });
});

describe("analysis and export workflows", () => {
  it("analyzes a fixture repository to stdout with statistics", async () => {
    const { context, output } = captureContext();
    await runAnalysisCommand(
      path.join(fixtures, "express-api"),
      { stats: true, exclude: [] },
      context,
    );
    const graph = JSON.parse(output().stdout) as {
      schemaVersion: string;
      statistics: { analyzedFiles: number };
    };
    expect(graph.schemaVersion).toBe("1.0.0");
    expect(graph.statistics.analyzedFiles).toBeGreaterThan(0);
    expect(output().stderr).toContain("Analysis statistics");
  });

  it("exports graph files and applies exclusion rules", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "insiderepo-cli-"));
    temporaryDirectories.push(directory);
    const destination = path.join(directory, "graph.json");
    const { context } = captureContext();
    await runAnalysisCommand(
      path.join(fixtures, "simple-typescript"),
      { output: destination, exclude: ["src/"] },
      context,
    );
    const graph = JSON.parse(await readFile(destination, "utf8")) as {
      nodes: { kind: string; path?: string }[];
    };
    const files = graph.nodes
      .filter((node) => node.kind === "file")
      .map((node) => node.path ?? "");
    expect(files.some((file) => file.startsWith("src/"))).toBe(false);
  });

  it("rejects invalid local paths and malformed URLs", async () => {
    const { context } = captureContext();
    await expect(
      runAnalysisCommand(
        path.join(os.tmpdir(), "insiderepo-missing-repository"),
        {},
        context,
      ),
    ).rejects.toMatchObject({ code: "invalid-path" });
    await expect(
      runAnalysisCommand(
        path.join(fixtures, "simple-typescript/package.json"),
        {},
        context,
      ),
    ).rejects.toMatchObject({ code: "invalid-path" });
    for (const url of [
      "https://gitlab.com/owner/repository",
      "https://github.com/owner",
      "https://github.com/owner/repository/tree/main",
      "http://github.com/owner/repository",
      "https://user:token@github.com/owner/repository",
      "https://github.com:8443/owner/repository",
    ])
      await expect(runAnalysisCommand(url, {}, context)).rejects.toMatchObject({
        code: "invalid-url",
      });
  });

  it("reports unavailable GitHub repositories without leaking temporary data", async () => {
    const before = await listImportDirectories();
    const notFound = captureContext({
      fetch: () => Promise.resolve(new Response("missing", { status: 404 })),
    });
    await expect(
      runAnalysisCommand(
        "https://github.com/example/missing",
        {},
        notFound.context,
      ),
    ).rejects.toMatchObject({ code: "not-found" });
    const offline = captureContext({
      fetch: () => Promise.reject(new TypeError("fetch failed")),
    });
    await expect(
      runAnalysisCommand(
        "https://github.com/example/project",
        {},
        offline.context,
      ),
    ).rejects.toMatchObject({ code: "unavailable" });
    expect(await listImportDirectories()).toEqual(before);
  });

  it("stops an interrupted analysis and writes no output", async () => {
    const controller = new AbortController();
    const reporter = createProgressReporter({ write: () => true });
    const { context, output } = captureContext({
      signal: controller.signal,
      reporter: {
        ...reporter,
        analysis: (progress) => {
          reporter.analysis(progress);
          if (progress.phase === "parsing")
            controller.abort(
              new DOMException("Operation interrupted", "AbortError"),
            );
        },
      },
    });
    const failure = await runAnalysisCommand(
      path.join(fixtures, "demo-showcase"),
      { progress: true },
      context,
    ).catch((error: unknown) => error);
    expect(isCancellation(failure)).toBe(true);
    expect(output().stdout).toBe("");
  });
});

describe("local workspace server", () => {
  it("encodes repository paths in loopback workspace URLs", () => {
    expect(workspaceUrl("http://127.0.0.1:4100", "/tmp/a repo")).toBe(
      "http://127.0.0.1:4100/workspace?repository=%2Ftmp%2Fa+repo",
    );
    expect(
      workspaceUrl("http://127.0.0.1:4100", "/tmp/repo", [
        "generated/",
        "*.snap",
      ]),
    ).toContain("exclude=generated%2F&exclude=*.snap");
  });

  it("uses argument arrays instead of a shell for browser launch", () => {
    const url = "http://127.0.0.1:3000/workspace?repository=x%26bad";
    expect(browserCommand("darwin", url)).toEqual({
      executable: "open",
      arguments: [url],
    });
    expect(browserCommand("linux", url)).toEqual({
      executable: "xdg-open",
      arguments: [url],
    });
    expect(browserCommand("win32", url).arguments.at(-1)).toBe(url);
  });

  it("reports occupied loopback ports before launching the app", async () => {
    const port = await occupyPort();
    if (port === undefined) return;
    await expect(startLocalServer(port)).rejects.toThrow(
      `Port ${port} is already in use.`,
    );
    await expect(selectPort(port, true)).rejects.toBeInstanceOf(PortInUseError);
  });

  it("falls back from an occupied default port", async () => {
    const port = await occupyPort();
    if (port === undefined) return;
    const selected = await selectPort(port, false);
    expect(selected).toBeGreaterThan(port);
  });
});

describe("progress reporter", () => {
  it("prints one line per phase when output is not a terminal", () => {
    let output = "";
    const reporter = createProgressReporter({
      write: (text) => (output += text),
    });
    reporter.import({ phase: "validating", completed: 0, total: 1 });
    for (let index = 0; index < 50; index += 1)
      reporter.import({
        phase: "downloading",
        completed: index * 1024,
        total: 51_200,
      });
    for (let index = 0; index < 50; index += 1)
      reporter.analysis({
        phase: "parsing",
        completed: index,
        total: 50,
        currentPath: `src/${index}.ts`,
      });
    reporter.analysis({ phase: "complete", completed: 1, total: 1 });
    expect(output.trim().split("\n")).toEqual([
      "Validating repository",
      "Downloading archive 0 B of 50.0 KB",
      "Parsing sources 0/50",
      "Analysis complete",
    ]);
  });

  it("redraws a throttled single line on terminals", () => {
    let output = "";
    let time = 0;
    const reporter = createProgressReporter(
      { write: (text) => (output += text), isTTY: true, columns: 40 },
      { now: () => time, intervalMs: 100 },
    );
    reporter.analysis({ phase: "scanning", completed: 1 });
    time = 10;
    reporter.analysis({ phase: "scanning", completed: 2 });
    time = 200;
    reporter.analysis({
      phase: "scanning",
      completed: 3,
      currentPath: "a/very/long/path/that/needs/truncation.ts",
    });
    reporter.analysis({ phase: "complete", completed: 1, total: 1 });
    expect(output).not.toContain("Scanning files 2");
    expect(output).toContain("…");
    expect(output.endsWith("Analysis complete\n")).toBe(true);
  });
});

async function listImportDirectories(): Promise<string[]> {
  return (await readdir(os.tmpdir()))
    .filter((entry) => entry.startsWith("insiderepo-github-"))
    .sort();
}
