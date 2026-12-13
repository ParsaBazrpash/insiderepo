<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/insiderepo-logo-dark.svg">
    <img src="docs/assets/insiderepo-logo-light.svg" alt="InsideRepo" width="330">
  </picture>
</p>

<p align="center">
  <strong>Turn any JavaScript or TypeScript repository into an interactive, evidence-backed architecture map — on your machine, without running its code.</strong>
</p>

<p align="center">
  <a href="https://github.com/ParsaBazrpash/insiderepo/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/ParsaBazrpash/insiderepo/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/github/license/ParsaBazrpash/insiderepo?color=4f46e5"></a>
  <img alt="Node.js 22 or newer" src="https://img.shields.io/badge/node-%E2%89%A522-339933?logo=node.js&logoColor=white">
  <img alt="Analyzes JavaScript and TypeScript" src="https://img.shields.io/badge/analyzes-JavaScript%20%7C%20TypeScript-3178c6?logo=typescript&logoColor=white">
  <img alt="Status: release candidate" src="https://img.shields.io/badge/status-0.1.0--rc.1-818cf8">
  <a href="https://github.com/ParsaBazrpash/insiderepo/commits/main"><img alt="Last commit" src="https://img.shields.io/github/last-commit/ParsaBazrpash/insiderepo"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="docs/README.md">Documentation</a> ·
  <a href="docs/demos/README.md">Reproducible demos</a> ·
  <a href="docs/demos/popular-repositories.md">Five real repositories</a> ·
  <a href="#roadmap">Roadmap</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<p align="center">
  <img src="docs/media/insiderepo-demo.png" alt="Animated walkthrough: InsideRepo analyzes the storefront demo repository, expands its architecture, shows module dependencies, highlights the change impact of src/lib/money.ts, explores static call paths from placeOrder, and finds a three-module circular dependency." width="900">
  <br>
  <sub>Real captures of the workspace analyzing <a href="examples/storefront"><code>examples/storefront</code></a>. Regenerate them with <code>pnpm media</code>; watch the <a href="docs/media/launch-demo.webm">18-second launch demo</a> or the <a href="docs/media/insiderepo-demo.webm">full capture</a>.</sub>
</p>

## Why InsideRepo

Joining a new code base, reviewing a risky change, or untangling a legacy module usually starts with hours of jumping between files to rebuild a mental model. InsideRepo builds that model for you from static analysis:

- **See the shape of a repository** — directories, modules, functions, API routes, and how they depend on each other.
- **Know what a change can touch** — direct and transitive dependents, the import path that connects them, and the tests that cover them.
- **Trust what you see** — every relationship carries source evidence (`file:line:column`) and a confidence level: _verified_ by syntax or resolution, _inferred_ from a framework convention, or _unresolved_. Nothing is guessed.
- **Keep code private** — analysis runs in a local process. Analyzed code is never executed, installed, or built, there is no telemetry, and no AI service is involved.

Use it to answer four concrete questions:

- Where are the entry points, hubs, routes, and architectural boundaries?
- What can depend on the file I am about to change, and through which path?
- Which call paths and dependency cycles can static analysis actually prove?
- What architectural relationships changed between two Git revisions?

## Quick start

InsideRepo needs **Node.js 22 or newer**. Running from source also needs **pnpm 11**.

**From source (works today):**

```bash
git clone https://github.com/ParsaBazrpash/insiderepo.git
cd insiderepo
pnpm install
pnpm build
node packages/cli/dist/index.js examples/storefront   # map the bundled demo repository
node packages/cli/dist/index.js /path/to/your/repo    # or any local JS/TS repository
```

The CLI analyzes the repository with terminal progress, starts the workspace on `http://127.0.0.1:3000` (the next free port if 3000 is busy), and opens your browser. Press <kbd>Ctrl</kbd>+<kbd>C</kbd> to stop it.

**From npm (after the first release):**

> [!NOTE]
> The `insiderepo` npm package is **not published yet**. Once `0.1.0-rc.1` is released, the commands below will work. Until then, use the source install above or [install a locally packed tarball](docs/installation.md#install-a-local-tarball).

```bash
npx insiderepo@next                                  # current directory
npx insiderepo@next /path/to/repository
npx insiderepo@next https://github.com/owner/repository
```

For development with hot reload, run `pnpm dev` and open `http://127.0.0.1:3000`. See [Getting started](docs/getting-started.md) for a guided first session.

## Core features

| Architecture exploration                                                                                                                                 | Dependency graph                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| ![Architecture view of the storefront demo with the src/services directory expanded and checkout.ts open in the inspector.](docs/media/architecture.png) | ![Module dependency graph of the storefront demo, with checkout.ts and its imports highlighted.](docs/media/dependency-graph.png) |
| Navigate the directory hierarchy one level at a time, with source previews and symbol lists in the inspector.                                            | Module imports and re-exports with verified, inferred, and unresolved edges drawn differently.                                    |

| Change impact analysis                                                                                                                                 | Function path exploration                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| ![Change impact of src/lib/money.ts: six direct and seven transitive dependents highlighted, with related tests listed.](docs/media/change-impact.png) | ![Static call paths from placeOrder through reserveStock, calculateTotal, and recordPurchase.](docs/media/call-paths.png) |
| Direct and transitive dependents with evidence paths, configurable depth, cycle handling, and related tests.                                           | Statically discoverable call paths, with unresolved and unsupported call sites listed instead of guessed.                 |

| Circular dependency detection                                                                                            | Onboarding guide                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| ![Cycle view showing cart.ts, pricing.ts, and promotions.ts importing each other.](docs/media/circular-dependencies.png) | ![Onboarding guide with a suggested reading order for the storefront demo.](docs/media/onboarding.png)  |
| Strongly connected module groups, marked on every view and expanded once instead of looping.                             | A deterministic reading order, entry points, configuration, API routes, data access, and tests — no AI. |

Also included:

- **API routes** — Next.js App Router and Pages API handlers and conventional Express routes, linked to their handler functions ([screenshot](docs/media/api-routes.png)).
- **Git revision comparison** — re-analyze two commits of a local repository and diff files, symbols, dependencies, relationships, and new cycles, without checking out or executing anything ([screenshot](docs/media/revision-compare.png)).
- **Indexed search** — files, directories, functions, classes, interfaces, types, modules, and endpoints, with <kbd>⌘</kbd>/<kbd>Ctrl</kbd>+<kbd>K</kbd> and keyboard navigation.
- **Exports** — the current filtered view as Mermaid, SVG, PNG, or JSON, plus the full versioned graph from the CLI.
- **Public GitHub import** — paste `https://github.com/owner/repository`, optionally pick a branch, tag, or commit, and InsideRepo downloads a bounded snapshot to a temporary directory.
- **Dark and light themes**, resizable panels, mobile layouts, and WCAG 2.1 AA checks in CI.

Every result above is reproducible: [`docs/demos`](docs/demos/README.md) shows the same analyses as text, and the [five-repository report](docs/demos/popular-repositories.md) covers pinned releases of Express, Axios, Zod, Commander.js, and Chalk without executing their code.

## Supported languages and frameworks

| Area               | Supported in this release                                                                                               |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Languages          | JavaScript (`.js`, `.jsx`, `.mjs`, `.cjs`) and TypeScript (`.ts`, `.tsx`, `.mts`, `.cts`)                               |
| Module systems     | ES modules, literal dynamic `import()`, CommonJS `require` (including `require("x").member`), re-exports                |
| Resolution         | Relative paths and directory indexes, TypeScript `baseUrl`/`paths`, npm/Yarn/pnpm workspace packages, external packages |
| Frameworks         | Next.js (App Router route handlers, Pages API), Express (router endpoints), React and Node.js detection                 |
| Package managers   | npm, pnpm, Yarn, Bun (detected from manifests and lockfiles)                                                            |
| Repository sources | Local directories, local Git revisions (comparison), public GitHub repositories                                         |

Other languages are not analyzed. They are never shown as supported. See [Supported frameworks](docs/supported-frameworks.md) for exact rules.

## CLI examples

```bash
insiderepo                                          # open the current directory in the workspace
insiderepo ../api --port 4100 --no-open --stats     # pick a port, print statistics, skip the browser
insiderepo https://github.com/expressjs/express --ref v5.1.0
insiderepo analyze . --progress > graph.json        # versioned graph JSON on stdout
insiderepo export . -o graph.json -x "generated/"   # write a graph file with an extra exclusion
```

Graph JSON is the only thing written to stdout, so piping is safe. Progress, statistics, and errors go to stderr. The full option list, exit codes, and safety limits are in the [CLI reference](docs/CLI.md).

## Privacy and security model

InsideRepo treats every analyzed repository as untrusted input.

- **No code execution.** It never runs repository scripts, hooks, package managers, builds, or modules. Git revision comparison reads object storage with `git ls-tree` and `git cat-file`, so repository-configured filters and hooks cannot run.
- **Local only.** The workspace server binds to `127.0.0.1` and rejects requests whose `Host` or `Origin` is not loopback, which blocks cross-site and DNS-rebinding access. A strict Content Security Policy limits the page to same-origin connections.
- **No telemetry.** The only network request InsideRepo makes is the GitHub archive download you ask for, to `codeload.github.com`, carrying only the owner, repository, and revision.
- **Bounded reads.** File, byte, directory, archive, and time limits; symlinks and special files outside the repository are refused; secrets and environment files are excluded by default.

Read the [privacy guide](docs/privacy.md) and the full threat model in [SECURITY.md](SECURITY.md). Report vulnerabilities privately as described there.

## Technical architecture

```mermaid
flowchart LR
  input["Local path or<br/>public GitHub URL"] --> core["core<br/>input resolution, limits,<br/>cancellation"]
  core --> analyzer["analyzer<br/>bounded scan, TypeScript parser,<br/>module resolution"]
  analyzer --> graph["graph<br/>impact, call paths, cycles,<br/>search, diff, exports"]
  graph --> cli["cli<br/>analyze / export JSON"]
  graph --> web["web (Next.js on 127.0.0.1)<br/>ELK layout, React Flow,<br/>inspector, onboarding"]
  shared["shared<br/>versioned graph contracts"] -.-> analyzer & graph & web
```

| Workspace           | Responsibility                                                        |
| ------------------- | --------------------------------------------------------------------- |
| `packages/shared`   | Versioned graph, evidence, and confidence contracts                   |
| `packages/analyzer` | Safe repository scanning and non-executing JS/TS static analysis      |
| `packages/graph`    | Dependency queries, impact, call paths, cycles, search, diff, exports |
| `packages/core`     | Local and GitHub input resolution, revision snapshots, orchestration  |
| `packages/cli`      | `insiderepo` command, local server lifecycle, npm package             |
| `apps/web`          | Next.js workspace UI and loopback analysis API                        |

The TypeScript Compiler API parses source into syntax trees; no language service is created and no module is loaded. Analysis produces a schema `1.0.0` knowledge graph with stable IDs. Details are in [ARCHITECTURE.md](ARCHITECTURE.md) and the [static analysis reference](docs/STATIC_ANALYSIS.md).

## Known limitations

InsideRepo prefers saying "unresolved" over guessing. That means:

- **Static, not runtime.** Impact and call paths describe supported static relationships. Dynamic dispatch, dependency injection, reflection, computed property calls, and data flow are not inferred.
- **Call resolution is narrow by design.** Unambiguous identifier calls and `this.method()` calls are resolved. Other call shapes are reported as unsupported diagnostics. Calls through CommonJS re-export chains such as `module.exports = require("./lib")` are currently reported as unresolved.
- **Framework coverage.** Next.js and conventional Express routers are recognized; custom wrappers may not be. `tsconfig` `extends` chains are not followed.
- **Bounded views.** Large graphs are capped at 70, 140, or 260 nodes per view; source previews cover up to 200 files and 2.5 MB per analysis. Layout runs on the browser's main thread, so the 260-node level can block input for up to about 0.8 s ([measurements](docs/PERFORMANCE.md)).
- **The workspace analyzes twice.** `insiderepo open` analyzes once in the CLI and again in the workspace server. Caching is planned.
- **Platforms.** Verified on macOS and on Linux in CI. Windows package verification is configured in CI but must pass on the release commit before Windows is described as verified.
- **GitHub import** supports public repositories within a 30 MB download, 150 MB extracted size, and 25,000 entries. Private repositories are not supported.

The full list lives in [docs/troubleshooting.md](docs/troubleshooting.md#known-limitations) and [CHANGELOG.md](CHANGELOG.md).

## Roadmap

- [x] JS/TS static analysis engine with evidence and confidence
- [x] Interactive architecture workspace with impact, call paths, cycles, onboarding, comparison, search, and exports
- [x] Local CLI and self-contained npm package (verified locally, not yet published)
- [ ] First npm release (`0.1.0-rc.1`, awaiting maintainer approval)
- [ ] Analysis caching so `insiderepo open` analyzes once
- [ ] Observe Windows package verification passing on the release commit
- [ ] URL-addressable selection and filters for shareable views
- [ ] Additional language adapters, driven by contributors and evidence

See [ROADMAP.md](ROADMAP.md) and [TASKS.md](TASKS.md) for detail.

## Contributing

Contributions are welcome — analyzer fixtures, framework conventions, UI polish, docs, and bug reports all help. Start with [CONTRIBUTING.md](CONTRIBUTING.md), then pick something from the [good first issues list](docs/community/good-first-issues.md). Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

```bash
pnpm install
pnpm validate   # format, lint, typecheck, unit tests, builds, smoke tests, package install test
pnpm e2e        # Playwright desktop and mobile journeys with accessibility checks
```

## License

[MIT](LICENSE) © InsideRepo contributors. Express, used in the reproducible demos, is MIT licensed by its authors and is downloaded at demo time, not redistributed.
