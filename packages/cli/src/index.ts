#!/usr/bin/env node
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { Command } from "commander";
import {
  analyzeRepository,
  detectSupportedLanguage,
} from "@insiderepo/analyzer";
import { serializeGraph } from "@insiderepo/graph";

const program = new Command()
  .name("insiderepo")
  .description("Explore a repository as an interactive architecture map.")
  .version("0.1.0");

program
  .command("detect")
  .description("Report whether a file path has first-release language support.")
  .argument("<path>", "source file path")
  .action((path: string) => {
    const language = detectSupportedLanguage(path);
    process.stdout.write(language ? `${language}\n` : "unsupported\n");
    process.exitCode = language ? 0 : 2;
  });

program
  .command("analyze")
  .description("Safely analyze a local JavaScript or TypeScript repository.")
  .argument("[repository]", "repository directory", ".")
  .option("-o, --output <file>", "write the knowledge graph to a JSON file")
  .option("--progress", "print analysis progress to stderr")
  .action(
    async (
      repository: string,
      commandOptions: { output?: string; progress?: boolean },
    ) => {
      const graph = await analyzeRepository(path.resolve(repository), {
        onProgress: commandOptions.progress
          ? (progress) => {
              process.stderr.write(
                `${progress.phase}: ${progress.completed}${progress.total === undefined ? "" : `/${progress.total}`}${progress.currentPath ? ` ${progress.currentPath}` : ""}\n`,
              );
            }
          : undefined,
      });
      const serialized = `${serializeGraph(graph)}\n`;
      if (commandOptions.output) {
        await writeFile(
          path.resolve(commandOptions.output),
          serialized,
          "utf8",
        );
        return;
      }
      process.stdout.write(serialized);
    },
  );

await program.parseAsync();
