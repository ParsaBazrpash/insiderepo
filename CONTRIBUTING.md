# Contributing

Thanks for helping make unfamiliar codebases easier to understand.

## Setup

1. Install Node.js 20.11+ and pnpm 11.
2. Run `pnpm install`.
3. Run `pnpm dev` for the web app or `pnpm validate` for all gates.

## Changes

- Discuss large features or architecture changes in an issue before investing heavily.
- Keep pull requests focused and include tests for behavior changes.
- Analyzer work needs a minimal fixture and source-evidence assertions.
- Document user-visible behavior, limitations, and security implications.
- Update `TASKS.md` and the `Unreleased` section of `CHANGELOG.md`.
- Do not add telemetry, hosted dependencies, AI requirements, or language-support claims without an accepted design.

Commit messages should be imperative and descriptive. Pull requests should explain the problem, approach, validation commands/results, screenshots for visual changes, and known tradeoffs. All contributions are accepted under the MIT license.
