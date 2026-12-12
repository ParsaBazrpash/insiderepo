# Testing strategy

## Quality gates

`pnpm validate` runs formatting checks, ESLint, strict TypeScript checks, Vitest suites, package builds, the production Next.js build, built-CLI runtime smoke tests, and the local package installation test. CI uses the committed lockfile and the same command.

`pnpm package:test` builds the standalone application and self-contained CLI and creates an npm tarball without publishing it. It checks the tarball contents and installs the tarball into a temporary directory. Through the installed `.bin` symlink, it checks the version and help, analyzes and exports several fixtures, and checks invalid-path, malformed-URL, missing-option, invalid-port, and occupied-port failures. It then launches the interactive workspace, calls the local API, confirms a DNS-rebinding `Host` header is rejected, and stops the launch with SIGINT, verifying that the port is released. Pass `--skip-build` to reuse an existing build.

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

The M1 suite implements these as focused scanner/analyzer fixtures and graph unit tests. It currently contains conformance coverage for simple TypeScript, React, Next.js routes, Express APIs, npm workspaces, circular imports, TypeScript aliases, unresolved imports, malformed source, size limits, custom exclusions, cancellation, and external symlinks. The call-path fixture proves a resolved call, an unresolved imported callee, and unsupported call diagnostics. Graph tests cover impact paths, cycles, related tests, static call paths, onboarding gaps, architecture diffs, search ranking, and filtered diagram export. Core tests compare two real Git commits through `git ls-tree` and `git cat-file`, prove that a repository-configured smudge filter and `core.fsmonitor` command never run, check that symlinks in a revision are not materialized, and run impact and call-path queries on the call-path fixture. Scanner and reader tests cover `.gitignore` files that are symlinks or FIFOs, followed links to FIFOs, `/dev/zero`, the directory limit, and nested trailing-slash ignore rules. Analyzer tests cover monorepo, root, renamed, and re-exported Next.js routes; imported Express handlers; catch-all `paths` fallback; and parser stack exhaustion. Web unit tests cover the source tokenizer's linear-time behavior on adversarial strings and the architecture projection's directory expansion. Future changes to analysis behavior must extend these fixtures instead of replacing them with mocked graph output.

## Browser and accessibility checks

`pnpm e2e` builds the production web application and runs Playwright against an isolated loopback port. The suite covers desktop Chrome and a Pixel 7 viewport. Axe checks the landing page and the analyzed workspace against WCAG 2 A/AA and WCAG 2.1 A/AA rules. The workspace journey analyzes `tests/fixtures/demo-showcase` with the real engine; production graph results are never mocked.

## Performance benchmarks

`pnpm bench` bundles `benchmarks/run.ts` and measures deterministic synthetic repositories (small: 60 modules, medium: 1,200, large: 10,000; generated into the OS temp directory by `benchmarks/generate.ts`) plus two real inputs: this repository and the compiled `dist/` of the installed `next` package. Each run happens in a fresh Node process. The harness records per-phase analysis time, graph index, cycle detection, search, every web projection mode, impact, call paths, onboarding, revision comparison, serialization, graph JSON size, and memory. `BENCH_RUNS` (default 3) sets runs per case and results are medians. `BENCH_CASE_TIMEOUT_MS` (default 15 minutes) records a case as failed instead of hanging. Pass case names, for example `pnpm bench synthetic-medium`, to run a subset. Results are written to `benchmarks/results/latest.json`. See [docs/PERFORMANCE.md](docs/PERFORMANCE.md) for recorded numbers. Benchmarks are not part of `pnpm validate` because their timings depend on the machine.

`benchmarks/render.bench.ts` measures browser layout and rendering. It analyzes the medium and large synthetic repositories through the production server, then times every mode and detail level in headless Chromium and records main-thread long tasks. Run it with `pnpm exec playwright test --config benchmarks/playwright.render.config.ts` after `pnpm --filter @insiderepo/web build`. Results are written to `benchmarks/results/render-latest.json`.

## Demonstrations and captures

`pnpm demos` regenerates `docs/demos/README.md` by running the built CLI on `examples/storefront`, `tests/fixtures/circular`, and Express 5.1.0 imported from GitHub, then running the graph queries the workspace uses. `pnpm demos --offline` skips the network target. Review the diff after analyzer changes: it is a coarse regression check on real code.

`pnpm media` regenerates the screenshots, animated PNG, and WebM recording in `docs/media` from the production build with Playwright. It requires a prior `pnpm build` and drives the real workspace, so it also fails when a documented journey breaks.

## Manual release checks

Verify a clean install, supported Node versions, first-run error messages, keyboard navigation, small-screen layout, no source-code network traffic, export readability, and accurate limitations in README/CHANGELOG.

CLI unit and integration coverage includes:

- Canonical and malformed GitHub URLs, revision validation, and non-directory and missing local paths.
- Unavailable GitHub repositories (404 and network failure) with no leftover temporary directories.
- Archive byte limits and stalled import timeouts.
- Analysis interrupted during parsing, with no output written.
- Exclusion rules and representative fixture analysis and export.
- Help and defaults, including the import timeout default.
- URL encoding and platform browser commands.
- Occupied explicit ports and default-port fallback, where loopback sockets are available.
- Terminal and redirected progress rendering.

Web unit tests cover the loopback request guard, including DNS-rebinding and forwarded-host cases. Live checks against public GitHub, covering ref selection, missing repositories and refs, timeouts, the 30 MB limit, and interrupting mid-download, need network access and are run manually before a release.
