# Changelog

All notable changes follow [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [semantic versioning](https://semver.org/spec/v2.0.0.html). Until `1.0.0`, minor versions may change the CLI and graph output; the graph `schemaVersion` changes only when the JSON contract changes.

## [Unreleased]

### Developer relations

- Added `MARKETING.md` with launch assets, verified positioning, platform-specific materials, community-rule safeguards, founder-only Show HN facts, and ten problem-led technical content concepts.
- Added `GROWTH.md` with an actual zero-star pre-launch baseline, explicitly labelled goals and planning ranges, ethical measurement, a 30-day calendar, and milestone plans for 100, 500, and 1,000 genuine stars.
- Added a reproducible 18-second product recording, wide and square social previews, refreshed product screenshots, and a generator for pinned architecture breakdowns of Express, Axios, Zod, Commander.js, and Chalk.
- Optimized the README around concrete developer questions, real media, and the five-repository evidence report.

### Release preparation

- Added the Phase 10 release-readiness audit, exact publish/release/verification commands, rollback procedure, and an explicit public-website deployment blocker.
- CI now verifies the packed CLI on macOS and Windows with Node 22 and on Linux with Node 24 and 26, in addition to the full Linux/Node 22 validation job.
- The local package test now uses an isolated npm cache, verifies a clean `npm uninstall`, and rejects source maps, declarations, and test directories in the tarball.
- The CLI is compiled for Node 22, matching its engine requirement. Package metadata now pins the npm registry and enables provenance.
- The package build generates and ships a third-party dependency/license inventory with license texts. The 2026-12-13 production audit reported no known npm advisories.
- The release workflow supports a short-lived granular token for the first publish and tokenless npm trusted publishing for subsequent releases.

## [0.1.0-rc.1]

First public release candidate. Prepared on 2026-12-11; not yet published to npm. Release notes: [docs/release-notes/0.1.0-rc.1.md](docs/release-notes/0.1.0-rc.1.md).

### Release preparation

- Original demo repository in `examples/storefront`, with three API routes, a service layer, a three-module import cycle, tests, an unresolved import, and unsupported call shapes.
- `pnpm demos` regenerates `docs/demos/README.md` from the built CLI and graph engine for the storefront demo, the circular fixture, and Express 5.1.0 downloaded from GitHub (`--offline` skips the download).
- `pnpm media` regenerates the README screenshots, an animated PNG walkthrough, and a WebM recording with Playwright against the production build.
- New documentation: getting started, installation, repository analysis, graph navigation, supported frameworks, privacy, troubleshooting, FAQ, extension development, performance, pre-release audit, and releasing. The README was rewritten with real captures.
- Community files: issue forms, pull request template, Code of Conduct, contributor guide, and a list of good first issues and help-wanted work.
- A manually triggered release workflow that verifies, packs, and checksums the package, then publishes only after approval in the `npm-release` environment.
- The `insiderepo` package version is `0.1.0-rc.1`, with npm keywords, author, and repository directory metadata.

### Changed in release preparation

- Analysis version `0.4.0`. `require("..")` and `require("../")` resolve to the parent directory's `index` file. `require("./x").member`, called requires such as `require("debug")("app")`, and bare `require("./x")` statements now record `imports` edges. On Express 5.1.0, unresolved references fell from 190 to 93, and `lib/utils.js` went from 1 to 7 direct dependents.
- Graph layout uses ELK `BRANDES_KOEPF` node placement instead of `NETWORK_SIMPLEX`. The 260-node Modules view of the 1,200-module synthetic repository went from 145 s to 1.5 s.
- The map refits after mode changes and directory expansion.
- CI uses `actions/checkout@v7`, `actions/setup-node@v7`, and `pnpm/action-setup@v6`, which run on Node 24.

### Fixed in release preparation

- The render benchmark reported zero long tasks because the reset step replaced the observed array.
- Compare-mode summary lists overlapped, and onboarding reading-order labels were centred.
- `packages/cli/README.md` and the landing page stated Node.js 20.11 instead of 22.
- `docs/PERFORMANCE.md` and `docs/AUDIT.md` were linked but missing.

### Added

- Product specification, technical architecture, roadmap, design system, security model, testing strategy, contributor guide, and persistent agent instructions.
- Strict TypeScript pnpm monorepo with shared formatting, linting, type-checking, tests, production builds, and GitHub Actions.
- Responsive Next.js/React Flow architecture workspace with search, selection, evidence inspection, minimap, and local-privacy context.
- Shared architecture graph contracts with evidence and confidence.
- JavaScript/TypeScript path detection, dependency-cycle detection, tests, a small CLI command, and a TypeScript analysis fixture.
- Bounded, gitignore-aware repository scanning with binary/sensitive/generated filtering, custom exclusions, cancellation, progress, limits, and symlink containment.
- Package manager, monorepo/workspace, entry-point, and Next.js/React/Express/Node.js detection.
- TypeScript Compiler API extraction for imports, dynamic imports, exports, declarations, calls, inheritance, module dependencies, and supported API routes.
- Relative, TypeScript-alias, workspace-package, external, and unresolved module resolution.
- Versioned knowledge graphs with stable IDs, source evidence, confidence, provenance, diagnostics, statistics, serialization, dependency indexes, cycle detection, grouping, and impact analysis.
- Conformance fixtures for TypeScript, React, Next.js, Express, monorepos, cycles, aliases, unresolved modules, and malformed source.
- `insiderepo analyze` CLI output with optional progress and JSON file writing.
- Premium responsive landing page and IDE-style live architecture workspace with original InsideRepo branding, dark/light themes, keyboard controls, and resizable panels.
- Same-origin NDJSON analysis route with real progress, bounded source previews, local-path selection, and temporary traversal-safe public GitHub archive import.
- Developer-friendly `insiderepo`, `open`, `analyze`, and `export` workflows with loopback server lifecycle management, progress, port/browser/exclusion/revision/statistics options, and clean shutdown.
- Shared local and public-GitHub input resolution with metadata, fixed-host archive fetching, redirect rejection, timeouts, cancellation, bounded extraction, revision validation, and temporary cleanup.
- Publish-ready `insiderepo` package metadata, self-contained CLI bundle, packaged standalone web application, and a local npm pack/install/analyze test. The package has not been published.
- ELK-powered React Flow projections for architecture, files, modules, supported functions, API routes, cycles, and selected-node impact, exposed only when supported by analysis data.
- Real repository explorer, module/language filters, minimap, fullscreen, relationship highlighting, confidence/provenance evidence, syntax-highlighted source, and JSON graph export.
- Analyzer-backed bundled demo fixture and production Playwright journeys across desktop/mobile viewports with automated WCAG AA checks.
- Change-impact reports with direct and transitive dependents, evidence-bearing dependency paths, configurable depth, cycle handling, and related-test discovery.
- Static call-path exploration from detected entry points and functions, including unresolved and unsupported call indicators.
- Deterministic onboarding guides covering overview, entry points, modules, configuration, supported APIs, discoverable data-access imports, tests, and a suggested reading order.
- Local Git revision comparison that reads two commits from Git object storage and re-analyzes them without executing repository code.
- Indexed search across files, directories, symbols, modules, and API endpoints, with keyboard result navigation and graph focus.
- Mermaid, SVG, PNG, and JSON export of the current filtered diagram selection.
- Call diagnostics for unresolved imported or ambiguous callees and for call shapes the analyzer does not expand.
- CLI terminal progress that redraws one throttled status line on terminals and prints one line per phase when redirected; default-port fallback; help examples; and a browser-launch failure that warns instead of stopping the server.
- Interactive GitHub imports are labeled `github.com/owner/repository@revision` in the workspace.
- `pnpm package:test` now drives the installed tarball through invalid input, an occupied port, a real workspace launch, the loopback request guard, and SIGINT shutdown.
- `pnpm bench`: a reproducible benchmark harness with deterministic small, medium, and large synthetic repositories plus two real code bases, measuring analysis phases, graph queries, every projection mode, serialization, and memory. Results are in `docs/PERFORMANCE.md`.
- Milestone 6 audit report in `docs/AUDIT.md`.

### Changed

- Node.js 22 or newer is required (Node 20 reached end-of-life in April 2026). The upgrade to `tar` 8, which closes 22 advisories in archive extraction, requires it.
- Next.js route edges are now `inferred` everywhere, matching the documented confidence model. Routes are found in monorepo workspace apps, the root `app/route.ts` maps to `/`, and renamed (`export { handler as GET }`) and re-exported handlers are recognized.
- Express routes whose handler is imported now link the handler to the endpoint. Previously this created a misleading `calls` edge and left the endpoint without a handler.
- The architecture view expands a directory one level at a time, attaches modules to their directories, and shows root-level modules. Expanding `src` no longer also expands `src2`.
- Landing-page preview copy no longer calls a static illustration "analyzed locally" or labels an inferred API route "Verified".

### Performance

- Revision comparison, onboarding, call-path diagnostics, cycle detection, and the architecture projection no longer scan every edge or node per item. On the 10,000-module synthetic repository the baseline did not finish the query suite within 15 minutes; see `docs/PERFORMANCE.md` for before and after measurements.
- Source parsing no longer searches the file inventory once per file, and evidence merging is linear.
- Graph indexes and dependency cycles are cached per immutable graph, so the workspace's projections, impact, and call paths reuse them. The inspector memoizes impact and call-path results.

### Fixed

- The installed `insiderepo` command did nothing when invoked through npm's `.bin` symlink.
- The packaged workspace server crashed on startup because pnpm's symlinked dependencies were flattened incorrectly. The tarball now ships a flat `node_modules` and omits platform-specific `sharp` binaries.
- The CLI's default GitHub import timeout was 30 milliseconds instead of 30 seconds.
- A Ctrl+C during a GitHub import exited with code 1 instead of 130.
- The landing-page accessibility scan was flaky because it could measure a theme color transition mid-flight. The scan now emulates reduced motion.
- A TypeScript `paths` catch-all such as `"*": ["src/*"]` marked every npm import as unresolved. Unmatched catch-alls now fall through to package resolution, and the most specific alias wins.
- A nested `.gitignore` pattern with a trailing slash (`cache/`) was anchored to its directory instead of matching at any depth.
- Paths such as `..cache` inside the repository were treated as outside it.
- A source file nested deeply enough to overflow the parser's stack aborted the whole analysis. It now produces a `source-too-complex` diagnostic.
- The workspace spun forever if the analysis stream ended without a result.
- Number-key mode shortcuts and Escape fired while typing in search and filter fields.
- Graph layout failures and PNG export failures were silent. Both now show an error.
- Graph nodes could not be selected or expanded from the keyboard. Enter selects the focused node and Space toggles a directory.
- Diagram downloads leaked object URLs.
- Copying the install command failed silently when clipboard access was denied.

### Security

- Local analysis and comparison APIs now require a loopback `Host` and an exactly matching `Origin`, reject cross-site fetch metadata, and ignore `X-Forwarded-Host`. This closes a DNS-rebinding path that could read local repositories.
- `pnpm dev` and `pnpm --filter @insiderepo/web start` bind to `127.0.0.1` instead of all interfaces.
- **Critical:** revision comparison used `git archive`, which runs smudge-filter commands configured in the analyzed repository's `.git/config`. Opening a hostile repository and comparing two revisions executed arbitrary commands. Snapshots are now read with `git ls-tree` and `git cat-file --batch`. Git runs with `core.fsmonitor` disabled, protocols disabled, and inherited `GIT_*` variables removed. Symlinks, submodules, and unsafe paths in a revision are not written.
- The source viewer's string-highlighting patterns backtracked exponentially: about 20 backslashes in one line froze the tab for over a second, and each additional backslash doubled the time. The patterns are now linear, and lines over 2,000 characters are shown unhighlighted.
- A `.gitignore`, `package.json`, or `tsconfig.json` that was a symlink to a FIFO or `/dev/zero` hung or exhausted memory, and followed source symlinks could point at FIFOs. All repository reads now use one bounded reader that refuses non-regular files. Scanning also enforces a 50,000-directory limit.
- Added a Content Security Policy with `connect-src 'self'`, plus `nosniff`, frame denial, `no-referrer`, and same-origin opener and resource policies. The `X-Powered-By` header is removed.
- Upgraded `tar` from 7.5.24 to 8.1.7, resolving 21 high and 1 moderate advisory in archive extraction (symlink escapes, PAX header forgery, and memory exhaustion).
- Mermaid and SVG exports strip markup characters and XML-invalid control characters from repository-controlled names.
- The comparison endpoint downloaded a GitHub repository before refusing it, and GitHub imports in the web app ignored a closed tab. Remote input is now refused up front and cancellation reaches the download.

### Known limitations

- Static analysis deliberately omits relationships that require runtime dispatch, computed resolution, or executing repository code. Impact and call paths are potential and discoverable, not observed runtime behavior.
- Browser source previews and graph projections are intentionally bounded. Private GitHub authentication is not implemented.
- Revision comparison needs a local Git repository. Downloaded GitHub snapshots and the bundled demo do not include history.
- Diagram PNG export rasterizes the structural SVG. It is not a screenshot of the interactive ELK layout.
- Calls through CommonJS re-export chains (`module.exports = require("./lib")`) are unresolved. `tsconfig` `extends` chains and the `package.json` `exports` map are not followed.
- Graph layout runs on the browser's main thread; the 260-node level can block input for up to about 0.8 s.
- `insiderepo open` analyzes twice, and there is no cache between runs.
- Windows is not verified. CI runs on Linux only.
