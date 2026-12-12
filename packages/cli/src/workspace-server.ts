import { access } from "node:fs/promises";
import { createServer } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn, type ChildProcess } from "node:child_process";
import type { ResolvedRepository } from "@insiderepo/core";
import {
  analyzeResolvedRepository,
  installCancellation,
  printStatistics,
  resolveRepository,
  type CommandContext,
  type RepositoryOptions,
} from "./workflow";

export type OpenCommandOptions = RepositoryOptions & {
  port: number;
  open: boolean;
  /** When false, an occupied default port falls back to the next free one. */
  strictPort?: boolean;
};

export const PORT_FALLBACK_ATTEMPTS = 20;

export async function runOpenCommand(
  repositoryInput: string,
  options: OpenCommandOptions,
  context: CommandContext,
): Promise<void> {
  const controller = new AbortController();
  const removeCancellation = installCancellation(controller);
  const signal = context.signal
    ? AbortSignal.any([context.signal, controller.signal])
    : controller.signal;
  const reporter = context.reporter;
  let repository: ResolvedRepository | undefined;
  let server: LocalServer | undefined;
  try {
    repository = await resolveRepository(repositoryInput, options, {
      ...context,
      signal,
    });
    const port = await selectPort(options.port, options.strictPort ?? true);
    if (port !== options.port)
      reporter?.message(`Port ${options.port} is in use; using ${port}.`);
    server = await startLocalServer(port, {
      signal,
      ...(repository.source === "github"
        ? {
            importedRepository: {
              root: repository.root,
              displayName: repository.displayName,
            },
          }
        : {}),
    });
    reporter?.message(`InsideRepo is running at ${server.origin}`);
    const graph = await analyzeResolvedRepository(repository, options, {
      reporter,
      signal,
    });
    reporter?.finish();
    if (options.stats) printStatistics(graph.statistics, context.stderr);
    const url = workspaceUrl(server.origin, repository.root, options.exclude);
    context.stderr.write(`Workspace: ${url}\n`);
    if (options.open) {
      try {
        await openBrowser(url);
      } catch (error) {
        context.stderr.write(
          `Could not open a browser (${errorMessage(error)}). Open the workspace URL manually.\n`,
        );
      }
    }
    context.stderr.write("Press Ctrl+C to stop.\n");
    await waitUntilStopped(server.process, signal);
    context.stderr.write("Stopping InsideRepo…\n");
  } finally {
    reporter?.finish();
    removeCancellation();
    await server?.close();
    await repository?.cleanup?.();
  }
}

export async function selectPort(
  preferred: number,
  strict: boolean,
): Promise<number> {
  const attempts = strict ? 1 : PORT_FALLBACK_ATTEMPTS;
  let lastError: unknown;
  for (let offset = 0; offset < attempts; offset += 1) {
    const port = preferred + offset;
    if (port > 65_535) break;
    try {
      await assertPortAvailable(port);
      return port;
    } catch (error) {
      if (!(error instanceof PortInUseError)) throw error;
      lastError = error;
    }
  }
  if (strict) throw lastError;
  throw new Error(
    `Ports ${preferred}–${Math.min(preferred + attempts - 1, 65_535)} are in use. Choose another with --port.`,
  );
}

export type LocalServer = {
  origin: string;
  process: ChildProcess;
  close: () => Promise<void>;
};

export async function startLocalServer(
  port: number,
  options: {
    signal?: AbortSignal;
    importedRepository?: { root: string; displayName: string };
  } = {},
): Promise<LocalServer> {
  const { signal } = options;
  await assertPortAvailable(port);
  const serverPath = await findWebServer();
  const child = spawn(process.execPath, [serverPath], {
    cwd: path.dirname(serverPath),
    env: {
      ...process.env,
      HOSTNAME: "127.0.0.1",
      PORT: String(port),
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      INSIDEREPO_DEMO_REPOSITORY: path.resolve(
        path.dirname(serverPath),
        "../../../demo",
      ),
      INSIDEREPO_IMPORTED_REPOSITORY: options.importedRepository
        ? JSON.stringify(options.importedRepository)
        : "",
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  let diagnostics = "";
  const capture = (chunk: Buffer | string) => {
    diagnostics = `${diagnostics}${String(chunk)}`.slice(-8_000);
  };
  child.stdout?.on("data", capture);
  child.stderr?.on("data", capture);
  const origin = `http://127.0.0.1:${port}`;
  try {
    await waitForServer(origin, child, signal);
  } catch (error) {
    await stopChild(child);
    const detail = diagnostics.trim();
    throw new Error(
      detail
        ? `Local application failed to start: ${detail}`
        : errorMessage(error),
    );
  }
  let closed = false;
  return {
    origin,
    process: child,
    close: async () => {
      if (closed) return;
      closed = true;
      await stopChild(child);
    },
  };
}

export function workspaceUrl(
  origin: string,
  repositoryRoot: string,
  exclusions: readonly string[] = [],
): string {
  const url = new URL("/workspace", origin);
  url.searchParams.set("repository", repositoryRoot);
  for (const exclusion of exclusions)
    url.searchParams.append("exclude", exclusion);
  return url.toString();
}

export async function openBrowser(url: string): Promise<void> {
  const command = browserCommand(process.platform, url);
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command.executable, command.arguments, {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}

export function browserCommand(
  platform: NodeJS.Platform,
  url: string,
): { executable: string; arguments: string[] } {
  if (platform === "darwin") return { executable: "open", arguments: [url] };
  if (platform === "win32")
    return {
      executable: "cmd",
      arguments: ["/d", "/s", "/c", "start", "", url],
    };
  return { executable: "xdg-open", arguments: [url] };
}

async function findWebServer(): Promise<string> {
  const configured = process.env.INSIDEREPO_WEB_SERVER;
  const cliDirectory = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    ...(configured ? [path.resolve(configured)] : []),
    path.join(cliDirectory, "app/apps/web/server.js"),
    path.resolve(
      cliDirectory,
      "../../../apps/web/.next/standalone/apps/web/server.js",
    ),
  ];
  for (const candidate of candidates) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      // Try the next development or packaged location.
    }
  }
  throw new Error(
    "The production web application is missing. Reinstall InsideRepo or rebuild the CLI package.",
  );
}

export class PortInUseError extends Error {
  constructor(readonly port: number) {
    super(`Port ${port} is already in use. Choose another with --port.`);
    this.name = "PortInUseError";
  }
}

async function assertPortAvailable(port: number): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const probe = createServer();
    probe.unref();
    probe.once("error", (error: NodeJS.ErrnoException) => {
      reject(error.code === "EADDRINUSE" ? new PortInUseError(port) : error);
    });
    probe.listen(port, "127.0.0.1", () => probe.close(() => resolve()));
  });
}

async function waitForServer(
  origin: string,
  child: ChildProcess,
  signal?: AbortSignal,
): Promise<void> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (signal?.aborted) throw abortReason(signal);
    if (child.exitCode !== null)
      throw new Error(`Local application exited with code ${child.exitCode}.`);
    try {
      const response = await fetch(origin, {
        signal: AbortSignal.timeout(1_000),
      });
      if (response.status < 500) return;
    } catch {
      // The server can refuse connections while Next.js initializes.
    }
    await delay(100, signal);
  }
  throw new Error("Timed out while starting the local application.");
}

async function waitUntilStopped(
  child: ChildProcess,
  signal: AbortSignal,
): Promise<void> {
  if (signal.aborted) return;
  await new Promise<void>((resolve, reject) => {
    const aborted = () => resolve();
    const exited = (
      code: number | null,
      childSignal: NodeJS.Signals | null,
    ) => {
      if (
        signal.aborted ||
        childSignal === "SIGTERM" ||
        childSignal === "SIGINT"
      )
        resolve();
      else
        reject(
          new Error(
            `Local application exited unexpectedly (${code ?? childSignal ?? "unknown"}).`,
          ),
        );
    };
    signal.addEventListener("abort", aborted, { once: true });
    child.once("exit", exited);
  });
}

async function stopChild(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exitPromise = new Promise<true>((resolve) =>
    child.once("exit", () => resolve(true)),
  );
  child.kill("SIGTERM");
  const exited = await Promise.race([
    exitPromise,
    new Promise<false>((resolve) => setTimeout(() => resolve(false), 5_000)),
  ]);
  if (!exited) child.kill("SIGKILL");
}

function delay(milliseconds: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(resolve, milliseconds);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timeout);
        reject(abortReason(signal));
      },
      { once: true },
    );
  });
}

function abortReason(signal: AbortSignal): Error {
  return signal.reason instanceof Error
    ? signal.reason
    : new DOMException("Operation canceled", "AbortError");
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
