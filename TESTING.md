# Testing strategy

## Quality gates

`pnpm validate` runs formatting checks, ESLint, strict TypeScript checks, Vitest suites, package builds, the production Next.js build, built-CLI runtime smoke tests, and the local package installation test. CI uses the committed lockfile and the same command.

`pnpm package:test` builds the standalone application and self-contained CLI, creates an npm tarball without publishing it, installs that tarball into a temporary directory, checks the installed version, analyzes the TypeScript fixture, validates the graph, and removes the temporary installation.

## Test layers

- **Unit:** path classification, resolution helpers, stable IDs, graph algorithms, projections, limits, serialization.
- **Analyzer integration:** small repository fixtures with exact expected facts, evidence, diagnostics, and graph snapshots.
- **Web component:** filtering, selection, confidence rendering, inspector evidence, loading/error states.
- **End-to-end:** production-build landing, repository selection, live demo analysis, graph navigation, capability-gated modes, theme behavior, keyboard search, and responsive layout in desktop and mobile Chromium.
- **Non-functional:** accessibility, large-graph performance, cancellation, malicious paths/content, deterministic repeated runs.

## Fixture policy

Fixtures are minimal, self-contained, license-compatible, and never execute during analysis. Each fixture states which capability it proves. Prefer constructed fixtures over copying real projects. Snapshot changes require inspection of semantic differences; do not update snapshots blindly.

## Required cases for M1

- JS/TS module formats and type-only imports.
- Relative, workspace, `paths`, unresolved, dynamic, and external imports.
- Re-exports, overloaded declarations, anonymous/default exports, and syntax errors.
- Ignored/generated directories, symlinks, binary/large files, Unicode paths, and permission errors.
- Acyclic, single-cycle, overlapping-cycle, and self-cycle graphs.

The M1 suite implements these as focused scanner/analyzer fixtures and graph unit tests. It currently contains conformance coverage for simple TypeScript, React, Next.js routes, Express APIs, npm workspaces, circular imports, TypeScript aliases, unresolved imports, malformed source, size limits, custom exclusions, cancellation, and external symlinks. The call-path fixture proves a resolved call, an unresolved imported callee, and unsupported call diagnostics. Graph tests cover impact paths, cycles, related tests, static call paths, onboarding gaps, architecture diffs, search ranking, and filtered diagram export. Core tests compare two real Git commits through `git archive` and run impact and call-path queries on the call-path fixture. Future changes to analysis behavior must extend these fixtures instead of replacing them with mocked graph output.

## Browser and accessibility checks

`pnpm e2e` builds the production web application and runs Playwright against an isolated loopback port. The suite covers desktop Chrome and a Pixel 7 viewport. Axe checks the landing page and the analyzed workspace against WCAG 2 A/AA and WCAG 2.1 A/AA rules. The workspace journey analyzes `tests/fixtures/demo-showcase` with the real engine; production graph results are never mocked.

## Manual release checks

Verify a clean install, supported Node versions, first-run error messages, keyboard navigation, small-screen layout, no source-code network traffic, export readability, and accurate limitations in README/CHANGELOG.

CLI unit and integration coverage includes canonical/malformed GitHub URLs, revision validation, unavailable local paths, archive byte limits, stalled import timeouts, cancellation primitives, exclusion rules, representative repository analysis, URL encoding, platform browser commands, occupied ports where loopback sockets are available, and installed-tarball execution.
