# InsideRepo

**See beyond the code.**

InsideRepo is an open-source, local-first codebase intelligence platform that turns software repositories into interactive architecture maps. The first release targets JavaScript and TypeScript and keeps analysis on the developer's machine.

> Status: early alpha. The repository now includes a production static-analysis engine for JavaScript and TypeScript, plus the interactive application shell. Connecting live analysis to the browser is the next milestone.

## Quick start

Requirements: Node.js 20.11+ and pnpm 11.

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`. Run all quality gates with:

```bash
pnpm validate
```

Analyze a repository and emit its versioned knowledge graph:

```bash
pnpm --filter @insiderepo/cli build
node packages/cli/dist/index.js analyze /path/to/repository --output graph.json --progress
```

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

- The web canvas still shows this workspace's foundation dataset; the live analyzer-to-UI transport is the next milestone.
- Static calls are resolved for unambiguous local/imported identifier calls and `this.method()` calls. Runtime dispatch, computed properties, reflection, and data flow are intentionally not guessed.
- Next.js App Router/Pages API and conventional Express router calls are supported. Custom framework wrappers may remain unrecognized.
- GitHub import, embedded source viewing, and visual exports remain roadmap items.
- Only JavaScript and TypeScript are analyzed semantically. Other languages are not claimed as supported.

Read [docs/STATIC_ANALYSIS.md](docs/STATIC_ANALYSIS.md), [PRODUCT.md](PRODUCT.md), [ARCHITECTURE.md](ARCHITECTURE.md), and [ROADMAP.md](ROADMAP.md) for the supported analysis surface and delivery plan.

## Community

Contributions are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md), follow [SECURITY.md](SECURITY.md) for vulnerability reports, and see [LICENSE](LICENSE) for MIT terms.
