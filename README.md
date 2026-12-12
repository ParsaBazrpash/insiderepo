# InsideRepo

**See beyond the code.**

InsideRepo is an open-source, local-first codebase intelligence platform that turns software repositories into interactive architecture maps. The first release targets JavaScript and TypeScript and keeps analysis on the developer's machine.

> Status: early alpha. The production JavaScript/TypeScript analyzer is connected to a responsive architecture explorer with evidence-backed impact, static call paths, onboarding, Git revision comparison, search, and filtered diagram export. None of these features execute repository code or require an AI service.

## Quick start

Requirements for source development: Node.js 20.11+ and pnpm 11.

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`. In the workspace, use the mode menu for change impact, static call paths, the onboarding guide, and Git revision comparison. Diagram export writes the current filtered view as Mermaid, SVG, PNG, or JSON.

Run all quality gates with:

```bash
pnpm validate
```

Enter an absolute local repository path, paste a public `https://github.com/owner/repository` URL, or open the clearly labeled bundled demo. The workspace streams real analysis progress and only exposes graph modes supported by the resulting data.

Run the desktop and mobile browser journeys, including automated WCAG checks, with:

```bash
pnpm e2e
```

Analyze a repository and emit its versioned knowledge graph:

```bash
pnpm --filter insiderepo build
node packages/cli/dist/index.js analyze /path/to/repository --output graph.json --progress
```

The CLI package has not been published to npm. After it is published, the intended launch commands are `npx insiderepo`, `npx insiderepo .`, `npx insiderepo /path/to/repository`, and `npx insiderepo https://github.com/owner/repository`. These are target commands, not currently available public installation instructions.

To verify the install workflow without publishing, build, pack, install, and exercise the tarball in a temporary directory:

```bash
pnpm package:test
```

The root command and `open` start a loopback-only local server, analyze the selected repository with progress, and open the interactive workspace. Use `--port`, `--no-open`, repeated `--exclude`, `--ref` for public GitHub imports, and `--stats` as needed. `analyze` emits the full graph to stdout or `--output`; `export` requires an output file. Run `node packages/cli/dist/index.js --help` for the complete option list.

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
- Revision comparison requires a local Git working tree. It re-analyzes archived trees and does not check out or execute either revision. Public GitHub downloads and the bundled demo have no Git history to compare.
- Diagram export matches the current filtered view. Mermaid and SVG are structural drawings, not pixel copies of the ELK canvas. PNG is a rasterization of that SVG.
- Next.js App Router/Pages API and conventional Express router calls are supported. Custom framework wrappers may remain unrecognized.
- Public GitHub import supports repositories whose archive fits the documented safety limits; private repository authentication is not implemented.
- Public GitHub import accepts canonical HTTPS repository URLs and an optional `--ref`. Downloads use a 30-second default timeout, a 30 MB compressed limit, a 150 MB extracted limit, and a 25,000-entry limit; imported files are temporary and removed when the command ends.
- The onboarding guide only lists evidence found in the indexed graph. Hidden files, credentials, and unrecognized data-access wrappers stay absent.
- Browser source previews are bounded to 200 files and 2.5 MB per response. Large graphs use detail-level caps instead of rendering every node.
- Only JavaScript and TypeScript are analyzed semantically. Other languages are not claimed as supported.

Read [docs/STATIC_ANALYSIS.md](docs/STATIC_ANALYSIS.md), [PRODUCT.md](PRODUCT.md), [ARCHITECTURE.md](ARCHITECTURE.md), and [ROADMAP.md](ROADMAP.md) for the supported analysis surface and delivery plan.

## Community

Contributions are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md), follow [SECURITY.md](SECURITY.md) for vulnerability reports, and see [LICENSE](LICENSE) for MIT terms.
