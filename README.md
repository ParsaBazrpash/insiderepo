# InsideRepo

**See beyond the code.**

InsideRepo is an open-source, local-first codebase intelligence platform that turns software repositories into interactive architecture maps. The first release targets JavaScript and TypeScript and keeps analysis on the developer's machine.

> Status: early alpha. The repository currently provides the application shell, shared graph contracts, path/language detection, and deterministic cycle detection. Full repository parsing is the next milestone.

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

- Repository traversal and TypeScript semantic import extraction are not implemented yet.
- The web canvas shows this workspace's milestone-one architecture dataset; it does not yet import arbitrary repositories.
- GitHub import, source navigation, exports, call paths, and impact analysis are roadmap items.
- Only JavaScript and TypeScript file paths are recognized. Other languages are not claimed as supported.

Read [PRODUCT.md](PRODUCT.md), [ARCHITECTURE.md](ARCHITECTURE.md), and [ROADMAP.md](ROADMAP.md) for the complete specification and delivery plan.

## Community

Contributions are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md), follow [SECURITY.md](SECURITY.md) for vulnerability reports, and see [LICENSE](LICENSE) for MIT terms.
