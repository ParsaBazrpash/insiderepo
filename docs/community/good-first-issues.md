# Good first issues and help wanted

Each item below is open work that was found while preparing `0.1.0-rc.1`, with the files involved and what "done" looks like. Maintainers can copy an item into a GitHub issue with the matching label. If you want to take one, comment on the issue first, or open one, so work is not duplicated.

Read [CONTRIBUTING.md](../../CONTRIBUTING.md) and [Extension development](../extension-development.md) before starting.

## Good first issues

Small, well-scoped changes that touch one area and come with a clear test.

### Recognize `const { Router } = require("express")` as a router factory

Express routes are detected when the receiver comes from `express()`, `express.Router()`, or `Router()` imported with an ES `import { Router } from "express"`. The CommonJS destructuring form is not recognized, so routes on `const router = Router()` are missed in CommonJS projects.

- **Where:** the `require` branch of `handleVariableStatement` in `packages/analyzer/src/typescript-analyzer.ts`, next to `expressFactories.add`.
- **Done when:** an object binding of `Router` from `require("express")` is added to `expressRouterFactories`, and a test in `repository-analyzer.test.ts` asserts the endpoint and its `handles-route` edge.

### Detect `app.all()` Express routes

`app.all("/health", handler)` registers a handler for every method but is not detected, because `ALL` is not in `HTTP_METHODS`.

- **Where:** `detectExpressRoute` in `typescript-analyzer.ts`. Use the method `ANY`, which Next.js Pages API routes already use.
- **Done when:** an `express-api` fixture case and a test show an `ANY /health` endpoint.

### Add a test for the comparison endpoint's remote-input refusal

`apps/web/app/api/compare/route.ts` refuses GitHub URLs before resolving them, so nothing is downloaded, but no automated test covers this. See [AUDIT.md](../AUDIT.md).

- **Where:** a new test next to `apps/web/lib/server/request-guard.test.ts`, or a route-level test.
- **Done when:** a test proves that a GitHub URL gets an error response without any network request.

### Add a `bench:render` script

The browser rendering benchmark has to be started with a long Playwright command (see [PERFORMANCE.md](../PERFORMANCE.md#reproducing)).

- **Where:** root `package.json`, `TESTING.md`, and `docs/PERFORMANCE.md`.
- **Done when:** `pnpm bench:render` builds the web app, runs `benchmarks/playwright.render.config.ts`, and the docs use it.

### Show the analysis version in the workspace

The graph JSON carries `analysisVersion`, but the UI does not show it, which makes accuracy reports harder to match to a release.

- **Where:** the workspace header or onboarding overview in `apps/web/components/workspace/`.
- **Done when:** the version is visible, does not crowd the toolbar on mobile, and an e2e assertion checks it.

## Help wanted

Larger changes that need some design. Please outline your approach in the issue before writing much code.

### Resolve calls through CommonJS re-export chains

`module.exports = require("./lib/express")` records the import, but calls made through the re-exported binding stay unresolved. In the Express 5.1.0 demo ([docs/demos](../demos/README.md)), all 601 unresolved `calls` edges and all 93 unresolved references are `express()` calls in tests and examples that reach `lib/express.js` through this re-export in `index.js`.

- **Where:** `pendingExports` and call resolution in `typescript-analyzer.ts`.
- **Done when:** the Express demo's unresolved count drops, a fixture covers single and chained re-exports, and ambiguous chains still produce `call-unresolved` instead of a guess.

### Follow `tsconfig` `extends` and the `package.json` `exports` map

Path aliases declared only in a base config, and package subpaths defined through `exports`, are not resolved today.

- **Where:** `repository-detection.ts` (tsconfig discovery) and `module-resolver.ts`.
- **Done when:** `extends` chains are followed with cycle and depth limits, through the bounded reader only, never resolving `extends` from `node_modules` packages that are not in the repository. Fixtures cover a relative base config, conditional `exports`, and the fallback when the target is missing.

### Run ELK layout in a Web Worker

Layout blocks the main thread for up to about 0.8 s at the 260-node level ([PERFORMANCE.md](../PERFORMANCE.md)).

- **Where:** `apps/web/lib/graph-layout.ts`. elkjs ships a worker build. The Content Security Policy must keep `worker-src` same-origin.
- **Done when:** the render benchmark shows no long task over 200 ms at 260 nodes, cancellation of stale layouts still works, and e2e tests pass.

### Verify and support Windows

Nothing has been verified on Windows. Node's Windows `SIGINT` emulation terminates processes instead of signalling them, which affects clean shutdown of the workspace server.

- **Where:** `.github/workflows/ci.yml` (add a `windows-latest` job), `packages/cli/src/workspace-server.ts`, and `packages/cli/scripts/test-local-package.mjs`.
- **Done when:** `pnpm validate` passes on Windows in CI, and the shutdown behaviour is documented or fixed.

### Analysis caching

`insiderepo open` analyzes once in the CLI and again in the workspace server, and nothing is cached between runs.

- **Where:** `packages/core` and the CLI-to-server handoff.
- **Done when:** a content-fingerprint and analysis-version keyed cache, with explicit invalidation and a documented location that never sits inside the analyzed repository, removes the second analysis.

### Shareable URLs for workspace state

The selected node, mode, and filters are not in the URL, so a view cannot be bookmarked or shared with a teammate who has the same checkout.

- **Where:** `apps/web/components/workspace/analysis-workspace.tsx`.
- **Done when:** mode, selection, detail level, and confidence filters round-trip through the URL without ever including source content.

### A CI-friendly check command

Teams could fail a build when a change introduces a new dependency cycle, using the existing `compareArchitectures` query.

- **Where:** a new CLI command in `packages/cli/src/index.ts`.
- **Done when:** the command has documented exit codes, machine-readable output, and tests, and needs a design issue first.

### More framework conventions

Fastify, NestJS controllers, Hono, and Koa routers are not recognized. Each one is a self-contained contribution: detection, a fixture with a near-miss, and documentation. See [Extension development](../extension-development.md#adding-a-framework-convention).
