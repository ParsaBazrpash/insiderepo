# Testing strategy

## Quality gates

`pnpm validate` runs formatting checks, ESLint, strict TypeScript checks, Vitest suites, package builds, and the production Next.js build. CI uses the committed lockfile and the same command.

## Test layers

- **Unit:** path classification, resolution helpers, stable IDs, graph algorithms, projections, limits, serialization.
- **Analyzer integration:** small repository fixtures with exact expected facts, evidence, diagnostics, and graph snapshots.
- **Web component:** filtering, selection, confidence rendering, inspector evidence, loading/error states.
- **End-to-end:** CLI launch, repository selection, completed analysis, navigation, cycle/impact workflows, and exports. Playwright begins when the live pipeline connects in M2/M3.
- **Non-functional:** accessibility, large-graph performance, cancellation, malicious paths/content, deterministic repeated runs.

## Fixture policy

Fixtures are minimal, self-contained, license-compatible, and never execute during analysis. Each fixture states which capability it proves. Prefer constructed fixtures over copying real projects. Snapshot changes require inspection of semantic differences; do not update snapshots blindly.

## Required cases for M1

- JS/TS module formats and type-only imports.
- Relative, workspace, `paths`, unresolved, dynamic, and external imports.
- Re-exports, overloaded declarations, anonymous/default exports, and syntax errors.
- Ignored/generated directories, symlinks, binary/large files, Unicode paths, and permission errors.
- Acyclic, single-cycle, overlapping-cycle, and self-cycle graphs.

## Manual release checks

Verify a clean install, supported Node versions, first-run error messages, keyboard navigation, small-screen layout, no source-code network traffic, export readability, and accurate limitations in README/CHANGELOG.
