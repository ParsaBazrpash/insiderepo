#!/usr/bin/env node
import { pathToFileURL } from "node:url";
import { Command, InvalidArgumentError, Option } from "commander";
import { detectSupportedLanguage } from "@insiderepo/analyzer";
import packageMetadata from "../package.json" with { type: "json" };
import { runAnalysisCommand, type AnalysisCommandOptions } from "./workflow";
import { runOpenCommand, type OpenCommandOptions } from "./workspace-server";

export const CLI_VERSION = packageMetadata.version;

export function createProgram(): Command {
  const program = new Command()
    .name("insiderepo")
    .description(
      "Explore a JavaScript or TypeScript repository as an interactive architecture map.",
    )
    .enablePositionalOptions()
    .version(CLI_VERSION)
    .argument(
      "[repository]",
      "local directory or public GitHub repository URL",
      ".",
    )
    .addOption(portOption())
    .option("--no-open", "do not open the browser automatically")
    .option(
      "-x, --exclude <pattern>",
      "add a gitignore-style exclusion",
      collect,
      [],
    )
    .option("--ref <revision>", "GitHub branch, tag, or commit to import")
    .option(
      "--timeout <seconds>",
      "GitHub import timeout in seconds",
      parseTimeout,
      30,
    )
    .option("--stats", "print analysis statistics")
    .action(async (repository: string, options: OpenCommandOptions) => {
      await runOpenCommand(repository, options);
    });

  program
    .command("open")
    .description("start the local workspace and open a repository")
    .argument(
      "[repository]",
      "local directory or public GitHub repository URL",
      ".",
    )
    .addOption(portOption())
    .option("--no-open", "do not open the browser automatically")
    .option(
      "-x, --exclude <pattern>",
      "add a gitignore-style exclusion",
      collect,
      [],
    )
    .option("--ref <revision>", "GitHub branch, tag, or commit to import")
    .option(
      "--timeout <seconds>",
      "GitHub import timeout in seconds",
      parseTimeout,
      30,
    )
    .option("--stats", "print analysis statistics")
    .action(async (repository: string, options: OpenCommandOptions) => {
      await runOpenCommand(repository, options);
    });

  program
    .command("analyze")
    .description("analyze a repository and emit its versioned graph as JSON")
    .argument(
      "[repository]",
      "local directory or public GitHub repository URL",
      ".",
    )
    .option("-o, --output <file>", "write JSON to a file instead of stdout")
    .option(
      "-x, --exclude <pattern>",
      "add a gitignore-style exclusion",
      collect,
      [],
    )
    .option("--ref <revision>", "GitHub branch, tag, or commit to import")
    .option(
      "--timeout <seconds>",
      "GitHub import timeout in seconds",
      parseTimeout,
      30,
    )
    .option("--progress", "print import and analysis progress")
    .option("--stats", "print analysis statistics")
    .action(async (repository: string, options: AnalysisCommandOptions) => {
      await runAnalysisCommand(repository, options);
    });

  program
    .command("export")
    .description("analyze a repository and export graph data")
    .argument(
      "[repository]",
      "local directory or public GitHub repository URL",
      ".",
    )
    .requiredOption("-o, --output <file>", "destination JSON file")
    .option(
      "-x, --exclude <pattern>",
      "add a gitignore-style exclusion",
      collect,
      [],
    )
    .option("--ref <revision>", "GitHub branch, tag, or commit to import")
    .option(
      "--timeout <seconds>",
      "GitHub import timeout in seconds",
      parseTimeout,
      30,
    )
    .option("--progress", "print import and analysis progress")
    .option("--stats", "print analysis statistics")
    .action(async (repository: string, options: AnalysisCommandOptions) => {
      await runAnalysisCommand(repository, options);
    });

  program
    .command("detect", { hidden: true })
    .description(
      "report whether a source path has first-release language support",
    )
    .argument("<path>", "source file path")
    .action((sourcePath: string) => {
      const language = detectSupportedLanguage(sourcePath);
      process.stdout.write(language ? `${language}\n` : "unsupported\n");
      process.exitCode = language ? 0 : 2;
    });

  return program;
}

function portOption() {
  return new Option("-p, --port <port>", "local loopback port")
    .default(3000)
    .argParser(parsePort);
}

export function parsePort(value: string): number {
  const port = Number(value);
  if (!Number.isSafeInteger(port) || port < 1 || port > 65_535)
    throw new InvalidArgumentError("port must be an integer from 1 to 65535");
  return port;
}

export function parseTimeout(value: string): number {
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 600)
    throw new InvalidArgumentError(
      "timeout must be greater than 0 and at most 600 seconds",
    );
  return Math.round(seconds * 1000);
}

function collect(value: string, previous: string[]): string[] {
  return [...previous, value];
}

async function main() {
  try {
    await createProgram().parseAsync();
  } catch (error) {
    if (isCancellation(error)) {
      process.stderr.write("Canceled.\n");
      process.exitCode = 130;
      return;
    }
    process.stderr.write(`Error: ${errorMessage(error)}\n`);
    process.exitCode = 1;
  }
}

function isCancellation(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) await main();
