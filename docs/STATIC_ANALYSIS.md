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

InsideRepo does not guess computed imports, runtime dependency injection, reflection, monkey patching, polymorphic dispatch, arbitrary Express wrappers, or calls through ambiguous/property-valued expressions. Failed local/alias/workspace resolution creates an `unresolved-reference` node, unresolved edge, and diagnostic instead of a fabricated target.

## Graph schema

Schema `1.0.0` contains repository, directory, file, module, function, class, interface, type, method, API endpoint, external-package, and unresolved-reference nodes. Edges contain a stable ID, relationship kind, confidence, provenance, and zero or more exact source references.

Confidence values:

- `verified`: direct syntax or deterministic module resolution.
- `inferred`: a documented framework convention.
- `unresolved`: source syntax exists but its target cannot be established.

Provenance values distinguish filesystem inventory, syntax, TypeScript resolution, manifests, and framework conventions. Graph output also includes diagnostics, repository metadata, entry points, workspace/framework detection, and complexity/count statistics.

## Graph queries

`@insiderepo/graph` provides indexed direct, transitive, and reverse dependencies; iterative strongly connected component detection for dependency cycles; bounded reverse change-impact traversal with evidence paths; module grouping; and stable JSON serialization. Unresolved edges are excluded from dependency traversal and cycle claims.

## API

```ts
import { analyzeRepository } from "@insiderepo/analyzer";

const graph = await analyzeRepository("/absolute/repository", {
  exclusions: ["fixtures/generated/"],
  limits: {
    maxFileBytes: 1_500_000,
    maxRepositoryBytes: 250_000_000,
    maxFiles: 50_000,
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
