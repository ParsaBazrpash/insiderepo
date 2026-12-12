# InsideRepo

**See beyond the code.**

InsideRepo is an open-source, local-first codebase intelligence platform that turns software repositories into interactive architecture maps. The first release targets JavaScript and TypeScript and keeps analysis on the developer's machine.

> Status: early alpha. The production JavaScript/TypeScript analyzer is connected to a responsive architecture explorer with evidence-backed impact, static call paths, onboarding, Git revision comparison, search, and filtered diagram export. None of these features execute repository code or require an AI service.

## Quick start

Requirements for source development: Node.js 22+ and pnpm 11.

```bash
pnpm install
pnpm dev
```

Open `http://127.0.0.1:3000` (the development server listens on loopback only). In the workspace, use the mode menu for change impact, static call paths, the onboarding guide, and Git revision comparison. Diagram export writes the current filtered view as Mermaid, SVG, PNG, or JSON.

Run all quality gates with:

```bash
pnpm validate
```

Enter an absolute local repository path, paste a public `https://github.com/owner/repository` URL, or open the clearly labeled bundled demo. The workspace streams real analysis progress and only exposes graph modes supported by the resulting data.

Run the desktop and mobile browser journeys, including automated WCAG checks, with:

```bash
pnpm e2e
```

## CLI

The `insiderepo` package has **not been published to npm**. After it is published, the intended launch commands are `npx insiderepo`, `npx insiderepo .`, `npx insiderepo /path/to/repository`, and `npx insiderepo https://github.com/owner/repository`. Until then, build and run it from source, or install a locally packed tarball:

```bash
pnpm --filter insiderepo build          # builds the web app and the self-contained CLI
node packages/cli/dist/index.js .       # open the current directory in the workspace

cd packages/cli && npm pack --ignore-scripts   # produces insiderepo-<version>.tgz
npm install --global ./insiderepo-0.1.0.tgz    # optional: install the local tarball
insiderepo /path/to/repository
```

Common workflows:

```bash
insiderepo                                         # open the current directory
insiderepo ../app --port 4100 --no-open --stats    # choose a port, skip browser launch
insiderepo https://github.com/owner/repo --ref v2  # import a public GitHub branch, tag, or commit
insiderepo analyze . --progress > graph.json       # print the versioned graph JSON
insiderepo export . -o graph.json -x "generated/"  # write a graph file with an exclusion
```

The default command (also `open`) validates or imports the repository, starts the bundled application on `127.0.0.1`, analyzes with terminal progress, opens the workspace, and cleans up on Ctrl+C. If port 3000 is busy and `--port` was not given, the next free port is used. Run `insiderepo --help` or see [docs/CLI.md](docs/CLI.md) for every option, exit code, and safety limit.

`pnpm package:test` verifies the install workflow without publishing: it packs and installs the tarball into a temporary directory, then exercises version/help, fixture analysis and export, invalid input, occupied ports, an interactive launch, the loopback request guard, and clean shutdown.

## Workspace

| Path                | Responsibility                                  |
| ------------------- | ----------------------------------------------- |
| `apps/web`          | Next.js UI and interactive architecture canvas  |
| `packages/analyzer` | Language-aware, non-executing static analysis   |
| `packages/graph`    | Graph algorithms and transformations            |
| `packages/core`     | Analysis orchestration and use cases            |
| `packages/cli`      | Local CLI entry point                           |
| `packages/shared`   | Stable graph contracts shared across boundaries |
| `tests/fixtures`    | Small repositories used by integration tests    |

## Current limitations

- Change impact and call paths describe supported static relationships. They identify potential effects and discoverable paths; they are not runtime traces and do not guarantee runtime behavior.
- Static calls are resolved for unambiguous local/imported identifier calls and `this.method()` calls. Other call shapes are reported as unsupported. Runtime dispatch, computed properties, reflection, and data flow are not guessed.
- Related tests are discovered from imports, calls, and `*.test` / `*.spec` / `__tests__` filename conventions. A convention match is inferred and does not prove that the test exercises the selection.
- Revision comparison requires a local Git working tree. It reads both revisions from Git object storage, without checkout, filters, or hooks, and re-analyzes them. Symlinks and submodules inside a revision are not materialized. Public GitHub downloads and the bundled demo have no Git history to compare.
- Diagram export matches the current filtered view. Mermaid and SVG are structural drawings, not pixel copies of the ELK canvas. PNG is a rasterization of that SVG.
- Next.js App Router/Pages API and conventional Express router calls are supported. Custom framework wrappers may remain unrecognized.
- Public GitHub import supports repositories whose archive fits the documented safety limits; private repository authentication is not implemented.
- Public GitHub import accepts canonical HTTPS repository URLs and an optional `--ref`. Downloads use a 30-second default timeout, a 30 MB compressed limit, a 150 MB extracted limit, and a 25,000-entry limit; imported files are temporary and removed when the command ends.
- The onboarding guide only lists evidence found in the indexed graph. Hidden files, credentials, and unrecognized data-access wrappers stay absent.
- Browser source previews are bounded to 200 files and 2.5 MB per response. Large graphs use detail-level caps instead of rendering every node.
- Only JavaScript and TypeScript are analyzed semantically. Other languages are not claimed as supported.
- Graph layout (ELK) runs on the browser's main thread. At the 260-node detail cap the page can pause briefly while a layout is computed.

The Milestone 6 audit, with security findings, measured performance, and release blockers, is in [docs/AUDIT.md](docs/AUDIT.md). Benchmarks are in [docs/PERFORMANCE.md](docs/PERFORMANCE.md).

Read [docs/STATIC_ANALYSIS.md](docs/STATIC_ANALYSIS.md), [PRODUCT.md](PRODUCT.md), [ARCHITECTURE.md](ARCHITECTURE.md), and [ROADMAP.md](ROADMAP.md) for the supported analysis surface and delivery plan.

## Community

Contributions are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md), follow [SECURITY.md](SECURITY.md) for vulnerability reports, and see [LICENSE](LICENSE) for MIT terms.
