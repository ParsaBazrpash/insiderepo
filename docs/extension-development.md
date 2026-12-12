# Extension development

InsideRepo does **not** have a runtime plugin API. Loading third-party plugins into a tool that reads untrusted repositories would weaken its security model, so extensions are contributed as reviewed source changes with fixtures and tests. This guide shows where each kind of extension lives and what a complete change looks like.

Read [ARCHITECTURE.md](../ARCHITECTURE.md) and the [static analysis reference](STATIC_ANALYSIS.md) first.

## Ground rules

Every extension must:

1. **Never execute analyzed code.** No `require`, `import()`, `eval`, child processes, or package managers on repository content. Read files only through the analyzer's bounded reader.
2. **Attach evidence.** Every new edge needs a confidence (`verified`, `inferred`, or `unresolved`), a provenance, and source references wherever syntax exists.
3. **Prefer unresolved over wrong.** If a target cannot be determined, emit an unresolved edge or a diagnostic. Never pick a likely target.
4. **Be deterministic.** The same input must produce the same nodes, edges, IDs, and ordering on every run. Do not depend on directory-listing order, timing, or randomness.
5. **Ship a fixture.** Add a minimal repository under `tests/fixtures/` that proves the behaviour, including at least one case that must _not_ match.
6. **Document the rule** in [supported-frameworks.md](supported-frameworks.md) and `CHANGELOG.md`, and bump `ANALYSIS_VERSION` in `packages/analyzer/src/repository-analyzer.ts` when the same input can now produce different facts.

## Where things live

| Extension                                       | Location                                                                                                                   |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Graph node and edge contracts                   | `packages/shared/src/index.ts`                                                                                             |
| File discovery, ignore rules, limits            | `packages/analyzer/src/scanner.ts`, `safe-read.ts`                                                                         |
| Language detection by extension                 | `packages/analyzer/src/language.ts`                                                                                        |
| Package manager, workspace, framework detection | `packages/analyzer/src/repository-detection.ts`                                                                            |
| Module resolution                               | `packages/analyzer/src/module-resolver.ts`                                                                                 |
| Syntax extraction and framework conventions     | `packages/analyzer/src/typescript-analyzer.ts`                                                                             |
| Graph queries                                   | `packages/graph/src/` (`query.ts`, `impact.ts`, `call-paths.ts`, `onboarding.ts`, `compare.ts`, `search.ts`, `diagram.ts`) |
| Workspace modes and projections                 | `apps/web/lib/graph-view.ts`, `apps/web/components/workspace/`                                                             |
| CLI commands                                    | `packages/cli/src/index.ts`, `workflow.ts`                                                                                 |

## Adding a framework convention

Framework conventions are the most common extension. Next.js and Express are good models.

1. **Detect the framework** in `detectFrameworks` (`repository-detection.ts`) from manifest dependencies. Add the name to `FrameworkDetection["name"]` in `packages/shared` if it is new.
2. **Recognize the convention** in `typescript-analyzer.ts`. See `detectNextRoutes` for file-path conventions and `detectExpressRoute` for call-site conventions. Gate the rule on the detected framework, so an unrelated `app.get()` in a non-Express project does not become a route.
3. **Emit nodes and edges.** API routes are `api-endpoint` nodes with `framework`, `method`, and `route` metadata, linked with `handles-route` edges. Convention-derived edges must be `inferred` with `framework-convention` provenance.
4. **Resolve handlers through existing bindings.** Use the file's declarations and imports, as Express does through `pendingRouteHandlers`, rather than matching names globally.
5. **Add a fixture**, such as `tests/fixtures/fastify-api/`, with a `package.json` that declares the framework, a few routes, and a near-miss that must not be detected. Assert exact nodes, edges, confidence, and evidence lines in `packages/analyzer/src/repository-analyzer.test.ts`:

```ts
it("detects Fastify routes registered on the instance", async () => {
  const graph = await analyzeRepository(fixture("fastify-api"));
  const route = graph.nodes.find((node) => node.name === "GET /users");
  expect(route?.framework).toBe("fastify");
  expect(
    graph.edges.find(
      (edge) => edge.kind === "handles-route" && edge.target === route?.id,
    ),
  ).toMatchObject({
    confidence: "inferred",
    provenance: "framework-convention",
  });
});
```

## Improving module or call resolution

- Resolution changes go in `module-resolver.ts`. Add unit cases for each specifier shape, and run `pnpm demos` to check that real-world numbers move in the expected direction. The Express section of [`docs/demos`](demos/README.md) is a useful regression check for CommonJS.
- Call resolution lives in `typescript-analyzer.ts`. A new call shape must resolve to exactly one declaration or produce a `call-unresolved` / `call-unsupported` diagnostic. Look at how `registeredRequires` and the file's `imports` bindings flow into call resolution.

## Adding a graph query

Graph queries are pure functions over a `KnowledgeGraph` in `packages/graph`. They must not read files or call the analyzer.

- Use `GraphIndex.for(graph)` for indexed adjacency instead of scanning `graph.edges` repeatedly. It is cached per graph.
- Exclude `unresolved` edges from claims, as impact and cycle detection do.
- Bound every traversal by depth and result count, and report truncation.
- Export the function and any limitation text from `packages/graph/src/index.ts`, and add tests in `intelligence.test.ts` or a new test file.

## Adding a workspace mode

1. Add the mode to `GRAPH_MODES` in `apps/web/lib/graph-view.ts`. Only the first seven modes get number-key shortcuts.
2. Make it available in `availableModes` only when the graph has evidence for it.
3. Build its projection in `projectGraph`, using the shared node cap and `nodeMarks` for highlights.
4. Add inspector content in `node-inspector.tsx` if the mode needs explanation, and a limitation notice if results are partial.
5. Add a unit test for the projection and extend `tests/e2e` if the mode changes navigation. Keep keyboard access and WCAG AA contrast. The e2e suite runs axe checks.

## Adding a language

A new language is a large change and needs an accepted design issue first. It needs a parser that does not execute code, a separate adapter beside `typescript-analyzer.ts` that produces the same node and edge contracts, resolution rules, fixtures matching the TypeScript fixture set, and documentation updates everywhere JavaScript and TypeScript are named as the supported set. Until then, the README and docs must not list the language as supported.

## Before opening a pull request

```bash
pnpm validate      # format, lint, typecheck, tests, builds, smoke tests, package install test
pnpm e2e           # if you touched the web app
pnpm demos         # if you changed analysis output; commit the regenerated docs/demos/README.md
```

Then follow the [pull request template](../.github/PULL_REQUEST_TEMPLATE.md).
