# Changelog

All notable changes follow [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project intends to use semantic versioning after its first release.

## [Unreleased]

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
- Local Git revision comparison that archives and re-analyzes two commits without executing repository code.
- Indexed search across files, directories, symbols, modules, and API endpoints, with keyboard result navigation and graph focus.
- Mermaid, SVG, PNG, and JSON export of the current filtered diagram selection.
- Call diagnostics for unresolved imported or ambiguous callees and for call shapes the analyzer does not expand. Analysis version is `0.3.0`.
- CLI terminal progress that redraws one throttled status line on terminals and prints one line per phase when redirected; default-port fallback; help examples; and a browser-launch failure that warns instead of stopping the server.
- Interactive GitHub imports are labeled `github.com/owner/repository@revision` in the workspace.
- `pnpm package:test` now drives the installed tarball through invalid input, an occupied port, a real workspace launch, the loopback request guard, and SIGINT shutdown.

### Fixed

- The installed `insiderepo` command did nothing when invoked through npm's `.bin` symlink.
- The packaged workspace server crashed on startup because pnpm's symlinked dependencies were flattened incorrectly. The tarball now ships a flat `node_modules` and omits platform-specific `sharp` binaries.
- The CLI's default GitHub import timeout was 30 milliseconds instead of 30 seconds.
- A Ctrl+C during a GitHub import exited with code 1 instead of 130.
- The landing-page accessibility scan was flaky because it could measure a theme color transition mid-flight. The scan now emulates reduced motion.

### Security

- Local analysis and comparison APIs now require a loopback `Host` and an exactly matching `Origin`, reject cross-site fetch metadata, and ignore `X-Forwarded-Host`. This closes a DNS-rebinding path that could read local repositories.
- `pnpm dev` and `pnpm --filter @insiderepo/web start` bind to `127.0.0.1` instead of all interfaces.

### Known limitations

- Static analysis deliberately omits relationships that require runtime dispatch, computed resolution, or executing repository code. Impact and call paths are potential and discoverable, not observed runtime behavior.
- Browser source previews and graph projections are intentionally bounded. Private GitHub authentication is not implemented.
- Revision comparison needs a local Git repository. Downloaded GitHub snapshots and the bundled demo do not include history.
- Diagram PNG export rasterizes the structural SVG. It is not a screenshot of the interactive ELK layout.
