# Frequently asked questions

## What is InsideRepo for?

Understanding a JavaScript or TypeScript code base you did not write, or no longer remember. It answers questions like "what is the shape of this repository?", "what depends on this file?", "how does this request reach the database layer?", and "where are the circular imports?" from static analysis, with the source line behind every answer.

## Is my code uploaded anywhere?

No. Analysis runs in a local process, the workspace server listens only on `127.0.0.1`, and there is no telemetry. The only outbound request is the GitHub archive download you trigger by entering a GitHub URL. See [Privacy](privacy.md).

## Does it run my code, install dependencies, or need a build?

No. Files are read as text and parsed into syntax trees. InsideRepo never runs scripts, package managers, builds, or modules from the analyzed repository, and it does not need `node_modules` to be installed.

## Does it use AI?

No. Every result comes from deterministic static analysis, and the same input produces the same graph. The onboarding guide is assembled from graph facts, not generated text.

## Which languages are supported?

JavaScript and TypeScript, including JSX, ES modules, and CommonJS. Other languages are not analyzed. See [Supported languages and frameworks](supported-frameworks.md) for exact rules.

## What do verified, inferred, and unresolved mean?

- **Verified:** proven by syntax or deterministic module resolution, such as an `import` that resolves to a file.
- **Inferred:** derived from a documented framework convention, such as a Next.js `route.ts` file exporting `GET`.
- **Unresolved:** the syntax is there, but the target could not be established, such as an import of a missing file.

Every relationship shows its confidence and its source evidence.

## How is this different from dependency-graph tools such as Madge or dependency-cruiser?

Those are mature, focused tools for module dependency graphs and rules, and they are a good fit if that is what you need. InsideRepo puts module dependencies next to function-level call paths, API routes, change impact with evidence paths and related tests, an onboarding guide, and Git revision comparison, all in one interactive, local workspace. It is also newer and narrower in other ways: for example, it has no rule engine for enforcing architecture constraints.

## How is this different from IDE "find references" or a language server?

A language server answers precise questions about one symbol with full type information. InsideRepo gives a repository-wide map: hierarchy, cross-module impact, cycles, and routes. It works without installing dependencies or loading a TypeScript program. In exchange, call resolution is less complete than a type checker's, and InsideRepo says so instead of guessing.

## Why are some calls missing?

Call resolution is intentionally narrow. Unambiguous identifier calls, imported functions, and `this.method()` are resolved. Property calls like `db.query()`, calls into external packages, and dynamically dispatched calls are reported as diagnostics rather than guessed. See [Troubleshooting](troubleshooting.md#analysis-results).

## Is change impact a guarantee that nothing else breaks?

No. It lists modules that statically depend on what you are changing, directly or transitively, plus the tests connected to them. Runtime behaviour, configuration, reflection, and data contracts can create effects that static analysis cannot see.

## How large a repository can it handle?

In benchmarks on an Apple M4, a 10,000-module synthetic repository (442,000 lines) analyzes in about 3.7 seconds, and the 4,334-file compiled `next` package (1.16 million lines) in about 10 seconds. The default limits are 50,000 files and 250 MB of source. The map shows at most 260 nodes at a time; search and directory expansion help you move through larger graphs. See [Performance](PERFORMANCE.md).

## Can I analyze private GitHub repositories?

Not through GitHub import, which supports public repositories only. Clone the repository yourself and analyze the local directory instead. Nothing about a local analysis leaves your machine.

## Can I use the output in CI or other tools?

Yes. `insiderepo analyze . > graph.json` writes a versioned JSON graph (schema `1.0.0`) with nodes, edges, evidence, diagnostics, and statistics. Note that the CLI does not yet offer a non-zero exit code for policy violations such as new cycles. That would be a welcome contribution.

## Does it work on Windows?

It has not been verified on Windows yet. macOS is tested locally and Linux in CI. See [Troubleshooting](troubleshooting.md#windows).

## Is it free?

Yes. InsideRepo is MIT licensed.

## How can I help?

Report bugs with a small reproduction, add a fixture for a pattern that is analyzed incorrectly, or pick up one of the [good first issues](community/good-first-issues.md). Start with [CONTRIBUTING.md](../CONTRIBUTING.md).
