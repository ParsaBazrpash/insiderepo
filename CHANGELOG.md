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
- ELK-powered React Flow projections for architecture, files, modules, supported functions, API routes, cycles, and selected-node impact, exposed only when supported by analysis data.
- Real repository explorer, module/language filters, minimap, fullscreen, relationship highlighting, confidence/provenance evidence, syntax-highlighted source, and JSON graph export.
- Analyzer-backed bundled demo fixture and production Playwright journeys across desktop/mobile viewports with automated WCAG AA checks.

### Known limitations

- Static analysis deliberately omits relationships that require runtime dispatch, computed resolution, or executing repository code.
- Browser source previews and graph projections are intentionally bounded; visual SVG/PNG/Mermaid export and private GitHub authentication are not yet implemented.
