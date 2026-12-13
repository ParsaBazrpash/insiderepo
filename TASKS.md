# Task tracker

Updated: 2026-12-13

## Completed

- [x] Define product scope, acceptance signals, exclusions, architecture, roadmap, design, security, and testing strategy.
- [x] Initialize strict TypeScript pnpm workspaces and shared quality commands.
- [x] Configure ESLint, Prettier, Vitest, Next.js builds, and GitHub Actions.
- [x] Create a responsive React Flow application shell with search, selection, evidence inspection, and truthful milestone data.
- [x] Define shared graph/evidence/confidence contracts.
- [x] Implement and test supported-path detection and deterministic dependency-cycle detection.
- [x] Add a minimal Commander CLI capability check and a TypeScript fixture.
- [x] Implement bounded recursive scanning with nested `.gitignore`, configurable exclusions, binary/secret/build filtering, cancellation, and safe symlink policy.
- [x] Detect package managers, workspaces, monorepos, entry points, and Next.js/React/Express/Node.js frameworks.
- [x] Extract JS/TS imports, supported dynamic imports, exports/re-exports, functions, classes, interfaces, type aliases, methods, calls, inheritance, and supported API routes.
- [x] Resolve relative imports, TypeScript path aliases, workspace packages, external packages, and unresolved references without executing repository code.
- [x] Add versioned knowledge-graph contracts with verified/inferred/unresolved confidence, provenance, and source evidence.
- [x] Add indexed direct/transitive/reverse dependency lookup, strongly connected dependency cycles, grouping, bounded impact analysis, stable serialization, and complexity statistics.
- [x] Add representative fixtures for TypeScript, React, Next.js, Express, monorepos, cycles, aliases, unresolved imports, and malformed source.
- [x] Add the end-to-end `insiderepo analyze` CLI workflow with progress and JSON output.
- [x] Connect the Next.js application to live analyzer progress and versioned graph results through a same-origin streaming API.
- [x] Replace the static shell with a branded landing page and responsive IDE-style repository workspace.
- [x] Add ELK/React Flow architecture, file, module, function, API, cycle, and selected-node impact projections gated by actual graph capabilities.
- [x] Add repository tree/module navigation, language/confidence filters, detail limits, relationship highlighting, fullscreen, source evidence, and JSON export.
- [x] Add bounded public GitHub import, safe temporary archive extraction, and a clearly labeled analyzer-backed demo repository.
- [x] Add dark/light themes, keyboard/resizable panels, mobile drawers, loading/error/empty states, and WCAG AA contrast/ARIA validation.
- [x] Add production Playwright journeys for desktop and mobile landing/workspace flows.
- [x] Add evidence-backed change impact with direct and transitive dependents, dependency paths, configurable depth, cycle handling, related-test discovery, and visual highlighting.
- [x] Add a static call-path explorer with entry points, multiple paths, source references, confidence, and unresolved or unsupported call indicators.
- [x] Add a deterministic onboarding guide for overview, entry points, modules, configuration, APIs, discoverable data access, tests, and reading order.
- [x] Add local Git revision comparison for added and removed files and symbols, dependency and relationship changes, and newly introduced cycles.
- [x] Add indexed search across files, directories, functions, classes, interfaces, types, modules, and API endpoints with keyboard navigation and graph focus.
- [x] Add Mermaid, SVG, PNG, and JSON exports of the current filtered diagram selection.
- [x] Add the loopback CLI launch lifecycle with progress, port/browser/exclusion/statistics controls, clean signal handling, and explicit analyze/export commands.
- [x] Share safe local/GitHub repository resolution across CLI and web with revision selection, metadata, timeouts, size limits, cancellation, temporary cleanup, and archive-host/path/link defenses.
- [x] Configure the self-contained npm tarball, standalone UI assets, version/help metadata, and a local pack/install/analyze verification workflow without publishing.
- [x] Harden Milestone 5: fix symlinked-bin startup, the packaged server's dependency layout, and the default import timeout; add loopback `Host`/`Origin` request guarding against DNS rebinding, loopback-only dev server, terminal progress, default-port fallback, GitHub labels in the workspace, and installed-package launch/shutdown verification.

- [x] Milestone 7 launch preparation: original storefront demo repository, reproducible `pnpm demos` output including Express 5.1.0, real screenshots and an animated walkthrough via `pnpm media`, rewritten README, full documentation set, community templates and Code of Conduct, good-first-issue list, `0.1.0-rc.1` version and release notes, an approval-gated release workflow, and launch drafts.
- [x] Improve CommonJS analysis (parent-directory, member, called, and bare requires; analysis version `0.4.0`) and fix the 145-second ELK layout at 260 nodes.
- [x] Phase 10 release preparation: current npm-name check, metadata/content audit, Node 22 build target, clean install/uninstall verification, cross-platform compatibility CI, provenance-capable token/OIDC release paths, generated third-party notices, dependency/security report, rollback procedure, and exact release commands in `docs/release-readiness.md`.
- [x] Phase 11 developer relations preparation: real short demo and refreshed screenshots, deterministic social previews, five pinned open-source architecture breakdowns, optimized README, repository metadata recommendations, seven platform-specific campaign kits, founder-only Show HN facts, ten technical content concepts, ethical measurement, and a 30-day organic-growth calendar in `MARKETING.md` and `GROWTH.md`.

## Awaiting product-owner approval

- [ ] Publish `insiderepo@0.1.0-rc.1` to npm under the `next` tag through `.github/workflows/release.yml`. The tarball is verified locally with `pnpm package:test`; do not publish without approval. See [docs/releasing.md](docs/releasing.md).
- [ ] Repository settings: enable private vulnerability reporting (required by `SECURITY.md`), create the `npm-release` environment with required reviewers and the `NPM_TOKEN` secret, add a description and topics, and create the `triage`, `analysis`, `good first issue`, and `help wanted` labels.
- [ ] Add a Code of Conduct enforcement contact to `CODE_OF_CONDUCT.md`.
- [ ] Approve the repository description, topics, social preview, and staggered platform campaigns in [MARKETING.md](MARKETING.md); nothing has been posted or changed externally.
- [ ] Begin the 30-day calendar in [GROWTH.md](GROWTH.md) only after the npm release and release-commit CI gates pass.
- [ ] Observe the new macOS Node 22, Windows Node 22, and Linux Node 24/26 package compatibility jobs passing on the release commit; do not describe Windows as verified before then.
- [ ] Approve the bundled-dependency license inventory, especially EPL-2.0 and CC-BY-4.0 obligations.

## Next — distribution and workflows

- [ ] Add analysis-version/content-fingerprint caching with explicit invalidation, so `insiderepo open` does not analyze twice (once in the CLI, once in the workspace server).
- [ ] Create a separate static public website (or explicit restricted public mode) before deploying. The loopback-only `apps/web` workspace must not be deployed as the public site.
- [ ] Add optional persistent import caching with explicit invalidation.
- [ ] Add URL-addressable selection and filter state.
- [ ] Resolve calls through CommonJS re-export chains (`module.exports = require(...)`); follow `tsconfig` `extends` and the `package.json` `exports` map.
- [ ] Move ELK layout into a Web Worker so the 260-node level does not block input.
- [ ] Contributor-sized items are listed in [docs/community/good-first-issues.md](docs/community/good-first-issues.md).

## Later

- [ ] Add an explicit private-GitHub authentication design.

## Blocked

None.
