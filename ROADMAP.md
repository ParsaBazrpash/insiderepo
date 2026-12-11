# Roadmap

Milestones describe outcomes, not dates. A milestone is complete only after its acceptance gates pass.

## M0 — Foundation (complete)

- Product, architecture, design, security, testing, and contributor documentation.
- pnpm/TypeScript monorepo, linting, formatting, unit tests, builds, and CI.
- Responsive interactive application shell and stable graph contracts.
- Honest path detection and cycle-detection primitives.

Exit: `pnpm validate` succeeds on a clean checkout and documentation matches behavior.

## M1 — Repository intelligence / static analysis engine (complete)

- Safe, cancellable file inventory with limits and ignore behavior.
- Workspace/package/framework detection.
- TypeScript Compiler API adapter for imports, exports, declarations, and source evidence.
- Deterministic graph construction, diagnostics, fixture conformance, and JSON snapshots.
- Versioned knowledge graph, evidence/provenance, static calls/inheritance/routes, indexed dependency queries, cycle detection, impact analysis, grouping, complexity statistics, progress, cancellation, and CLI JSON output.

Exit: representative JS/TS fixtures produce stable, evidence-backed graphs without executing project code.

## M2 — Architecture explorer (next)

- Connect the application to live local analysis and progress events.
- ELK worker layout, hierarchy navigation, search/filter, edge inspection, cycle view, and source viewer.
- Large-graph performance budget and graceful degradation.

Exit: a developer can analyze and navigate a medium repository end-to-end.

## M3 — Distribution and workflows

- CLI local-server lifecycle and package distribution design.
- Public GitHub import into a safe local cache.
- Impact traversal, supported call paths, Mermaid/SVG/PNG/JSON exports.
- Playwright journeys, accessibility audit, installation docs, and release artifacts.

Exit: repeatable install-to-map experience with export and documented platform support.

## Later

- Additional language adapters based on evidence and contributors.
- Optional, user-configured AI explanations over selected local graph context.
- Team/commercial capabilities that do not weaken the open-source local workflow.
