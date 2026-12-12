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
- `analyzer`: filesystem inventory and language adapters. The TypeScript adapter uses the Compiler API for syntax and bounded inventory-backed module resolution. No module is loaded or executed.
- `graph`: cycle detection, hierarchy, traversal, projections, and export transformations. Pure functions where possible.
- `core`: use-case orchestration, limits, cancellation, caching, and progress events.
- `cli`: command parsing, repository validation, local server lifecycle, and browser launch.
- `web`: rendering, interaction state, layout workers, source inspection, search, onboarding, revision comparison, and filtered diagram exports.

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

Steps 1–7 are implemented in the analyzer and graph packages. Persistent caching remains deferred until the live local server can own cache invalidation. The analyzer streams phase progress, accepts an `AbortSignal`, and produces schema `1.0.0` graphs. Revision comparison repeats steps 1–7 for two archived Git trees and diffs the resulting graphs in `graph`. The browser never receives unrestricted filesystem access; comparison runs in the local Next.js route.

## Evidence and confidence

`verified` means a parser/resolver found direct syntax or configuration evidence. `inferred` means a documented framework convention supports the relationship. `unresolved` records source syntax whose target cannot be established and must not render as fact. Each supported edge stores repository-relative file/line/column evidence where available.

## Extensibility

Language adapters return common facts rather than graph/UI objects. A future adapter must define supported extensions, detection, parsing, resolution, symbol extraction, diagnostics, fixtures, and capability flags. Capability flags prevent the product from implying parity between languages.

## Technology decisions

- Next.js supplies a maintained React application and local server packaging.
- React Flow handles graph interaction and ELK.js supplies layered automatic layout. UI projections are capped by detail level before layout so large repositories do not render every node.
- TypeScript Compiler API is preferred to Tree-sitter for first-release JS/TS semantics. Tree-sitter remains suitable for future syntax-first adapters.
- The current adapter uses the TypeScript parser for safe syntax trees and a bounded, inventory-backed resolver. It does not create or execute a language service or load repository modules.
- pnpm workspaces enforce package boundaries with a single lockfile.
- Vitest covers unit/integration behavior; Playwright covers production desktop/mobile workflows and Axe accessibility checks.
- Data remains in memory or local cache. No database or hosted service is justified for the first release.

## Browser analysis transport

Repository input resolution is owned by `core` and shared by the CLI and Next.js routes. Local input is canonicalized and checked as a readable directory. GitHub input is restricted to canonical public repository URLs and fetched from a fixed HTTPS archive host with manual redirect rejection, revision validation, byte/entry/depth/time limits, cancellation, traversal/link filtering, and process-owned temporary storage.

The CLI validates or imports the repository, starts the packaged Next.js standalone server on `127.0.0.1`, analyzes with terminal progress, then opens a URL-encoded workspace URL. It owns the server child process and imported directory until SIGINT, SIGTERM, or an unexpected server exit, then terminates and cleans up. Browser launching uses platform argument arrays without a shell. An occupied default port falls back to the next free port; an explicit `--port` does not. GitHub snapshot labels reach the server through the child environment. The production npm tarball contains the standalone server with a flat, symlink-free `node_modules` (pnpm's isolated layout does not survive `npm pack`), static assets, the bundled demo, and a self-contained CLI bundle.

The Next.js route invokes `core` directly and streams newline-delimited JSON progress followed by the versioned graph and a bounded source map. The client validates the stream shape before rendering. A loopback `Host` and matching `Origin` guard (`apps/web/lib/server/request-guard.ts`) protects local filesystem authority against cross-origin and DNS-rebinding requests; source paths are re-contained under the canonical analysis root.

## Architectural decision records

Material changes should add `docs/adr/NNNN-title.md` describing context, decision, alternatives, and consequences. Current decisions are recorded here until the first ADR is needed.
