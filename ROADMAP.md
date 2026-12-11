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

## M2 — Architecture explorer (complete)

- Connect the application to live local analysis and streamed progress events.
- ELK layered layout, hierarchy navigation, search/filter, node and edge inspection, cycle/impact views, and source preview.
- Responsive three-pane workspace, dark/light themes, accessible controls, and bounded large-graph projections.
- Public GitHub import with temporary, bounded, traversal-safe extraction.
- Desktop/mobile Playwright journeys and automated WCAG checks.

Exit: a developer can analyze and navigate a medium repository end-to-end.

## M3 — Distribution and workflows (next)

- CLI local-server lifecycle, package distribution, and release artifacts.
- Analysis-version/content-fingerprint caching with explicit invalidation.
- URL-addressable selection and filter state.
- Private GitHub authentication only after an explicit credential design.

Filtered Mermaid, SVG, PNG, and JSON exports shipped with M4. Exit: repeatable install-to-map experience with documented platform support.

## M4 — Advanced codebase intelligence (complete)

- Change-impact traversal with evidence paths, configurable depth, cycles, related tests, and highlighted nodes.
- Static call-path exploration that stays distinct from runtime traces.
- Deterministic onboarding guide with source links and explicit gaps.
- Local Git revision comparison of files, symbols, dependencies, relationships, and new cycles.
- Indexed symbol search with keyboard navigation and graph focus.
- Filtered-view Mermaid, SVG, PNG, and JSON export.

Exit: each feature is backed by analyzer or graph output, tested, and labeled when evidence is missing or static analysis cannot decide.

## Later

- Additional language adapters based on evidence and contributors.
- Optional, user-configured AI explanations over selected local graph context.
- Team/commercial capabilities that do not weaken the open-source local workflow.
