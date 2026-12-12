# Contributing

Thanks for helping make unfamiliar codebases easier to understand. Bug reports, analysis-accuracy reports with a small reproduction, fixtures, framework conventions, documentation, and UI improvements are all welcome.

By participating you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md). Report security issues privately as described in [SECURITY.md](SECURITY.md), not in public issues.

## Where to start

- **Found a wrong or missing relationship?** Open an [analysis accuracy issue](https://github.com/ParsaBazrpash/insiderepo/issues/new/choose) with the smallest code sample that shows it. These become test fixtures.
- **Want to write code?** Pick an item from [good first issues and help wanted](docs/community/good-first-issues.md), and comment on the issue before starting.
- **Larger ideas** (new languages, new modes, a plugin system) need a design discussion in an issue before implementation.

## Setup

You need Node.js 22 or newer and pnpm 11. The exact pnpm version is pinned in `package.json`.

```bash
git clone https://github.com/ParsaBazrpash/insiderepo.git
cd insiderepo
pnpm install
pnpm dev                      # web app with hot reload on http://127.0.0.1:3000
pnpm build                    # web app and CLI
node packages/cli/dist/index.js examples/storefront   # try the built CLI
```

## Repository layout

| Path                | Contents                                                                 |
| ------------------- | ------------------------------------------------------------------------ |
| `packages/shared`   | Graph, evidence, and confidence contracts                                |
| `packages/analyzer` | Scanner, bounded reader, detection, module resolution, TypeScript parser |
| `packages/graph`    | Queries: impact, call paths, cycles, onboarding, compare, search, export |
| `packages/core`     | Local and GitHub input, revision snapshots                               |
| `packages/cli`      | `insiderepo` command and npm packaging                                   |
| `apps/web`          | Next.js workspace and loopback API                                       |
| `tests/fixtures`    | Small repositories used by analyzer and end-to-end tests                 |
| `tests/e2e`         | Playwright journeys with accessibility checks                            |
| `examples`          | The storefront demo used by docs, demos, and screenshots                 |
| `benchmarks`        | Analysis and rendering benchmarks                                        |
| `scripts`           | Demo and media generators                                                |

[ARCHITECTURE.md](ARCHITECTURE.md) explains how the pieces fit together.

## Commands

| Command         | What it does                                                                                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm validate` | Format check, lint, typecheck, unit tests, builds, CLI smoke tests, and the local package install test. CI runs this.                                                     |
| `pnpm test`     | Vitest suites in every package.                                                                                                                                           |
| `pnpm e2e`      | Production build plus Playwright on desktop and mobile Chromium, with axe WCAG checks.                                                                                    |
| `pnpm demos`    | Regenerates `docs/demos/README.md` from real analysis. `pnpm demos --offline` skips the Express download, which also drops that section, so do not commit an offline run. |
| `pnpm media`    | Regenerates README screenshots and the demo animation. Requires a prior `pnpm build`.                                                                                     |
| `pnpm bench`    | Analysis benchmarks (several minutes). See [docs/PERFORMANCE.md](docs/PERFORMANCE.md).                                                                                    |
| `pnpm format`   | Applies Prettier.                                                                                                                                                         |

The first `pnpm e2e` or `pnpm media` run needs Playwright's Chromium: `pnpm exec playwright install chromium`.

## Rules that keep InsideRepo trustworthy

- **Never execute analyzed code.** No importing, requiring, building, installing, or running anything from a repository being analyzed. Read repository files only through the bounded reader.
- **Evidence or nothing.** New relationships need a confidence, a provenance, and source references. When the target is uncertain, emit an unresolved edge or a diagnostic.
- **No silent network access or telemetry.** The only outbound request is the user-initiated GitHub import.
- **Honest claims.** Do not document a language, framework, or feature as supported until it works and is tested.
- **Strict TypeScript.** No `any`, unchecked casts, or hidden global state.

## Making a change

1. Branch from `main`.
2. Make the change with tests. Analyzer work needs a minimal fixture under `tests/fixtures/` and exact assertions on nodes, edges, confidence, and evidence lines. Do not replace fixture tests with mocked graphs.
3. Update documentation for user-visible behaviour and limitations, the `Unreleased` section of `CHANGELOG.md`, and `TASKS.md` if scope changed. Bump `ANALYSIS_VERSION` if the same input can now produce different facts.
4. Run `pnpm validate`, and `pnpm e2e` if you touched the web app.
5. Open a pull request using the template. Describe the problem, the approach, the commands you ran with their results, screenshots for visual changes, and known tradeoffs.

Keep pull requests focused. Commit messages should be imperative and descriptive, such as "Resolve parent-directory requires".

## Reviews

Maintainers aim to give a first response to issues and pull requests within a week. Reviews focus on correctness of evidence, safety, test coverage, and accessibility. It is fine to open a draft pull request early to ask for direction.

## License

All contributions are accepted under the [MIT license](LICENSE).
