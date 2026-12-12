# Static analysis reference

## Safety model

InsideRepo reads repositories as untrusted data. It does not import source modules, execute scripts, invoke package managers, run build hooks, or follow symbolic directories. Paths are canonicalized and accepted files are bounded by configurable file-count, per-file, and aggregate-byte limits. An `AbortSignal` can cancel scanning and parsing between files.

Default exclusions include VCS metadata, dependency directories, common build/generated outputs, coverage, caches, minified JavaScript, source maps, binary files, environment files, credentials, and private-key formats. `.gitignore` files are applied relative to the directory where they occur. Callers can add exclusions through `ScanOptions.exclusions`.

## Supported inputs

- JavaScript: `.js`, `.jsx`, `.mjs`, `.cjs`
- TypeScript: `.ts`, `.tsx`, `.mts`, `.cts`
- npm, pnpm, Yarn, and Bun package-manager signals
- npm/Yarn `workspaces` and pnpm workspace package discovery
- Relative modules, common TypeScript `baseUrl`/`paths` aliases, workspace package names, and external packages
- Next.js, React, Express, and standard Node.js manifest signals

## Extracted facts

The TypeScript parser extracts static imports, literal dynamic imports, CommonJS `require` assignments, exports/re-exports, functions (including arrow/function expressions), classes, interfaces, type aliases, class methods/accessors/constructors, unambiguous identifier calls, `this.method()` calls, class inheritance, and module relationships.

Framework conventions add Next.js App Router HTTP exports, Pages API files, and conventional Express router endpoints. Convention-derived route relationships are marked `inferred`; direct syntax and resolved modules are `verified`.

Next.js routes are recognized under `app/` or `src/app/` (and `pages/api/`) relative to the repository root and to every workspace package that declares `next`, so monorepo apps such as `apps/web/app/api/users/route.ts` are found. The root `app/route.ts` maps to `/`. Route handlers are resolved after exports, so `export { handler as GET }` and `export { GET } from "./handlers"` are recognized. Express handlers passed by name resolve to the local or imported declaration; a handler name that resolves nowhere attaches the route to its module and records a `route-handler-unresolved` diagnostic. Route handlers never produce `calls` edges.

For TypeScript `paths`, the most specific pattern wins (an exact match, then the longest wildcard prefix). If a catch-all pattern such as `"*": ["src/*"]` does not match a file, resolution falls through to workspace and external packages, so `import "zod"` is still external. A specific alias that does not resolve is reported as unresolved. `tsconfig` `extends` chains are not followed.

InsideRepo does not guess computed imports, runtime dependency injection, reflection, monkey patching, polymorphic dispatch, arbitrary Express wrappers, or calls through ambiguous/property-valued expressions. Failed local/alias/workspace resolution creates an `unresolved-reference` node, unresolved edge, and diagnostic instead of a fabricated target.

Identifier calls that import a missing export, or that match more than one local declaration, become unresolved `calls` edges. Calls with no unique local or imported target, including external package calls and property calls other than `this.method()`, produce `call-unsupported` diagnostics and no invented callee. Each file keeps at most 40 of these call diagnostics.

## Graph schema

Schema `1.0.0` contains repository, directory, file, module, function, class, interface, type, method, API endpoint, external-package, and unresolved-reference nodes. Edges contain a stable ID, relationship kind, confidence, provenance, and zero or more exact source references.

Confidence values:

- `verified`: direct syntax or deterministic module resolution.
- `inferred`: a documented framework convention.
- `unresolved`: source syntax exists but its target cannot be established.

Provenance values distinguish filesystem inventory, syntax, TypeScript resolution, manifests, and framework conventions. Graph output also includes diagnostics, repository metadata, entry points, workspace/framework detection, and complexity/count statistics.

## Graph queries

`@insiderepo/graph` provides indexed direct, transitive, and reverse dependencies; iterative strongly connected component detection for dependency cycles; bounded reverse change-impact traversal with evidence paths; module grouping; and stable JSON serialization. Unresolved edges are excluded from dependency traversal, impact claims, and cycle claims.

`inspectChangeImpact` separates direct and transitive dependents, keeps the shortest evidence path, records cycles instead of looping, and stops at a caller-supplied depth. Related tests come from verified or inferred import/call edges out of test files, or from an inferred `*.test` / `*.spec` / `__tests__` filename convention. The report states that these are potential effects, not runtime guarantees.

`exploreStaticCallPaths` walks resolved `calls` edges from an entry point or function, returns multiple simple paths with confidence and source locations, and stops at cycles, unresolved edges, and the depth limit. Unsupported calls remain diagnostics beside the path. The result is not a runtime trace.

`buildOnboardingGuide` summarizes only facts present on the graph: repository metadata, entry points, high-connectivity modules, recognized configuration files, API endpoints, imports of known database or ORM packages, and test files. Missing sections say that no evidence was found. No AI service is used.

`compareArchitectures` diffs two knowledge graphs by stable id. It reports added and removed files and symbols, dependency target changes, added and removed relationships, and dependency cycles present in the head graph but not the base. A uniquely named declaration whose only difference is its source offset is not listed as removed. `compareRepositoryRevisions` in `@insiderepo/core` resolves two Git commits, lists each tree with `git ls-tree`, writes regular blobs from `git cat-file --batch` into a temporary directory, analyzes the trees, and deletes the temporary copies. It does not check out the revisions, use `git archive`, run filters or hooks, or execute repository code. Symlinks and submodules in the revision are not materialized.

`GraphSearchIndex` searches indexed files, directories, functions, classes, interfaces, type aliases, modules, and API endpoints. Results are ranked by name and path and returned in stable order.

`exportMermaid`, `exportSvg`, and `exportDiagramJson` serialize the node and edge set the caller passes. The workspace passes the current filtered projection, so exports follow the active selection and filters. PNG download rasterizes the SVG in the browser.

## API

```ts
import { analyzeRepository } from "@insiderepo/analyzer";

const graph = await analyzeRepository("/absolute/repository", {
  exclusions: ["fixtures/generated/"],
  limits: {
    maxFileBytes: 1_500_000,
    maxRepositoryBytes: 250_000_000,
    maxFiles: 50_000,
    maxDirectories: 50_000,
  },
  signal: abortController.signal,
  onProgress(progress) {
    console.log(progress.phase, progress.completed, progress.total);
  },
});
```

The CLI exposes the same engine:

```bash
insiderepo analyze ./repository --output graph.json --progress
```
