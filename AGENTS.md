# Agent instructions

These instructions apply to every automated coding agent working in this repository.

## Product truth

- InsideRepo is a local-first architecture exploration tool. Preserve privacy and never execute code from an analyzed repository.
- JavaScript and TypeScript are the only first-release analysis targets. Never present planned analyzers or heuristics as working features.
- Prefer deterministic static analysis. Every discovered relationship must support source evidence and a confidence level.
- Keep analysis independent of the UI. Domain contracts live in `packages/shared`; analysis, graph algorithms, orchestration, CLI, and UI stay in their named workspaces.

## Working agreement

- Inspect nearby code and documentation before editing. Preserve unrelated user changes and avoid destructive Git commands.
- Use strict TypeScript. Avoid `any`, unchecked casts, hidden global state, and dependencies that add little value.
- Never execute, install, build, or import code from a repository being analyzed. Treat paths, source, manifests, and Git data as untrusted input.
- Add or update tests for behavior changes. Use small fixtures for analyzer integration tests.
- Before handoff, run `pnpm validate` when dependencies are available. Report exact failures; never fabricate results.
- Update `TASKS.md`, `CHANGELOG.md`, and relevant design documents when scope or behavior changes.
- Do not publish, deploy, create paid resources, or commit credentials. Do not add telemetry without explicit product-owner approval and a documented opt-in design.

## UI standards

- Keep the architecture map central. Optimize for dense, legible technical information instead of decorative dashboard widgets.
- Maintain keyboard access, visible focus, semantic HTML, responsive behavior, and WCAG AA contrast.
- Clearly distinguish factual, inferred, and unknown relationships. Source evidence must remain reachable from a visual relationship.

## Definition of done

A change is complete only when it compiles, passes relevant lint/type/test/build gates, includes real behavior (not a disguised placeholder), documents limitations, and leaves task tracking accurate.
