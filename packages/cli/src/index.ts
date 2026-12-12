#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { Command, InvalidArgumentError, Option } from "commander";
import { detectSupportedLanguage } from "@insiderepo/analyzer";
import { DEFAULT_IMPORT_LIMITS, RepositoryInputError } from "@insiderepo/core";
import packageMetadata from "../package.json" with { type: "json" };
import { createProgressReporter } from "./progress";
import {
  runAnalysisCommand,
  type AnalysisCommandOptions,
  type CommandContext,
} from "./workflow";
import { runOpenCommand, type OpenCommandOptions } from "./workspace-server";

export const CLI_VERSION = packageMetadata.version;
export const DEFAULT_PORT = 3000;

const REPOSITORY_ARGUMENT_DESCRIPTION =
  "local directory or public https://github.com/owner/repository URL";

export function createProgram(
  context: CommandContext = defaultContext(),
): Command {
  const program = new Command()
    .name("insiderepo")
    .description(
      "Explore a JavaScript or TypeScript repository as an interactive architecture map.\nEverything runs locally; analyzed code is never executed.",
    )
    .enablePositionalOptions()
    .showHelpAfterError("(run with --help for usage)")
    .version(CLI_VERSION, "-v, --version", "print the InsideRepo version")
    .helpOption("-h, --help", "show help");

  const open = (command: Command) =>
    addRepositoryOptions(
      command
        .argument("[repository]", REPOSITORY_ARGUMENT_DESCRIPTION, ".")
        .addOption(portOption())
        .option("--no-open", "do not open the browser automatically"),
    )
      .option("--stats", "print analysis statistics")
      .action(
        async (
          repository: string,
          options: OpenCommandOptions,
          command: Command,
        ) => {
          await runOpenCommand(
            repository,
            {
              ...options,
              strictPort: command.getOptionValueSource("port") !== "default",
            },
            context,
          );
        },
      );

  open(program).addHelpText(
    "after",
    `
Examples:
  $ insiderepo                         open the current directory
  $ insiderepo ../my-app --port 4100   open another directory on port 4100
  $ insiderepo https://github.com/owner/repository --ref main
  $ insiderepo analyze . --stats -o graph.json
  $ insiderepo export . -o graph.json --exclude "generated/"`,
  );

  open(
    program
      .command("open")
      .description("start the local workspace and open a repository (default)"),
  );

  const analysis = (command: Command) =>
    addRepositoryOptions(
      command.argument("[repository]", REPOSITORY_ARGUMENT_DESCRIPTION, "."),
    )
      .option("--progress", "print import and analysis progress to stderr")
      .option("--stats", "print analysis statistics to stderr")
      .action(async (repository: string, options: AnalysisCommandOptions) => {
        await runAnalysisCommand(repository, options, context);
      });

  analysis(
    program
      .command("analyze")
      .description(
        "analyze a repository and print its versioned graph JSON to stdout",
      )
      .option("-o, --output <file>", "write JSON to a file instead of stdout"),
  );

  analysis(
    program
      .command("export")
      .description("analyze a repository and write its graph JSON to a file")
      .requiredOption("-o, --output <file>", "destination JSON file"),
  );

  program
    .command("detect", { hidden: true })
    .description(
      "report whether a source path has first-release language support",
    )
    .argument("<path>", "source file path")
    .action((sourcePath: string) => {
      const language = detectSupportedLanguage(sourcePath);
      context.stdout.write(language ? `${language}\n` : "unsupported\n");
      process.exitCode = language ? 0 : 2;
    });

  return program;
}

function addRepositoryOptions(command: Command): Command {
  return command
    .option(
      "-x, --exclude <pattern>",
      "add a gitignore-style exclusion (repeatable)",
      collect,
    )
    .option(
      "--ref <revision>",
      "GitHub branch, tag, or commit to import (GitHub URLs only)",
    )
    .addOption(
      new Option("--timeout <seconds>", "GitHub import timeout in seconds")
        .default(DEFAULT_IMPORT_LIMITS.timeoutMs, "30")
        .argParser(parseTimeout),
    );
}

function portOption() {
  return new Option("-p, --port <port>", "loopback port")
    .default(DEFAULT_PORT, `${DEFAULT_PORT}, or the next free port`)
    .argParser(parsePort);
}

export function parsePort(value: string): number {
  const port = Number(value);
  if (
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(port) ||
    port < 1 ||
    port > 65_535
  )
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

function collect(value: string, previous: string[] | undefined): string[] {
  return [...(previous ?? []), value];
}

function defaultContext(): CommandContext {
  return {
    stdout: process.stdout,
    stderr: process.stderr,
    reporter: createProgressReporter(process.stderr),
  };
}

export async function main(argv: readonly string[] = process.argv) {
  try {
    await createProgram().parseAsync([...argv]);
  } catch (error) {
    if (isCancellation(error)) {
      process.stderr.write("\nCanceled.\n");
      process.exitCode = 130;
      return;
    }
    process.stderr.write(`Error: ${errorMessage(error)}\n`);
    process.exitCode = 1;
  }
}

export function isCancellation(error: unknown): boolean {
  if (error instanceof RepositoryInputError) return error.code === "canceled";
  return error instanceof DOMException && error.name === "AbortError";
}

function errorMessage(error: unknown): string {
  if (error instanceof DOMException && error.name === "TimeoutError")
    return "The operation timed out.";
  return error instanceof Error ? error.message : String(error);
}

if (isEntryPoint(process.argv[1])) await main();

function isEntryPoint(entry: string | undefined): boolean {
  if (!entry) return false;
  try {
    return import.meta.url === pathToFileURL(realpathSync(entry)).href;
  } catch {
    return false;
  }
}
