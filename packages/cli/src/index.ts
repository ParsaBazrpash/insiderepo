#!/usr/bin/env node
import { Command } from "commander";
import { detectSupportedLanguage } from "@insiderepo/analyzer";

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

program.parse();
