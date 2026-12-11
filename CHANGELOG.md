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

### Known limitations

- The UI has not yet been connected to live analysis and still displays the implemented workspace architecture.
- Static analysis deliberately omits relationships that require runtime dispatch, computed resolution, or executing repository code.
