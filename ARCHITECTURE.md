# Technical architecture

## Context

InsideRepo runs as a local Node.js process with a browser UI. The CLI owns repository access and starts the web application. Analysis results cross the boundary as versioned graph data; the browser never needs unrestricted filesystem access.

```text
CLI / local process
  ├─ safe repository reader
  ├─ analyzer adapters → normalized facts
  ├─ graph builder → immutable architecture graph
  └─ local API / event stream
                 ↓
Next.js UI → filters → ELK layout → React Flow → inspector / exports
```

## Workspace boundaries

- `shared`: dependency-light domain types, schemas, protocol/version identifiers.
- `analyzer`: filesystem inventory and language adapters. The TypeScript adapter will use the Compiler API for syntax and module resolution. No module is loaded or executed.
- `graph`: cycle detection, hierarchy, traversal, projections, and export transformations. Pure functions where possible.
- `core`: use-case orchestration, limits, cancellation, caching, and progress events.
- `cli`: command parsing, repository validation, local server lifecycle, and browser launch.
- `web`: rendering, interaction state, layout workers, source inspection, and exports.

Dependencies point inward: `web` and `cli` may call `core`; `core` calls `analyzer` and `graph`; all may depend on `shared`. Analysis packages never import UI code.

## Analysis pipeline

1. Canonicalize the requested root and validate it as a readable directory.
2. Inventory files with ignore rules, symlink policy, file/count/byte limits, and cancellation.
3. Detect workspace/package/framework signals from manifests and file structure.
4. Parse supported files into normalized symbols and relationships using an analyzer adapter.
5. Resolve imports under documented TypeScript/Node rules; preserve unresolved imports as diagnostics.
6. Construct an immutable graph with stable IDs derived from repository-relative identity.
7. Run graph algorithms and materialize UI projections.
8. Cache by analysis version plus content fingerprint. Never use caches as evidence after their input changes.

Steps 1–7 are implemented in the analyzer and graph packages. Persistent caching remains deferred until the live local server can own cache invalidation. The analyzer streams phase progress, accepts an `AbortSignal`, and produces schema `1.0.0` graphs.

## Evidence and confidence

`certain` means a parser/resolver found direct syntax or configuration evidence. `inferred` means a documented framework convention supports the relationship. `unknown` records an unresolved relationship and must not render as fact. Each edge stores one or more repository-relative file/line/column locations.

## Extensibility

Language adapters return common facts rather than graph/UI objects. A future adapter must define supported extensions, detection, parsing, resolution, symbol extraction, diagnostics, fixtures, and capability flags. Capability flags prevent the product from implying parity between languages.

## Technology decisions

- Next.js supplies a maintained React application and local server packaging.
- React Flow handles graph interaction; ELK.js will run in a worker for deterministic layered layout once dynamic graphs land.
- TypeScript Compiler API is preferred to Tree-sitter for first-release JS/TS semantics. Tree-sitter remains suitable for future syntax-first adapters.
- The current adapter uses the TypeScript parser for safe syntax trees and a bounded, inventory-backed resolver. It does not create or execute a language service or load repository modules.
- pnpm workspaces enforce package boundaries with a single lockfile.
- Vitest covers unit/integration behavior; Playwright arrives with end-to-end workflows in milestone 3.
- Data remains in memory or local cache. No database or hosted service is justified for the first release.

## Architectural decision records

Material changes should add `docs/adr/NNNN-title.md` describing context, decision, alternatives, and consequences. Current decisions are recorded here until the first ADR is needed.
