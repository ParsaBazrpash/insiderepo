# Supported languages and frameworks

InsideRepo `0.1.0-rc.1` analyzes **JavaScript and TypeScript only**. This page lists exactly what is recognized. Anything not listed here is not analyzed and is not claimed.

## Languages and files

| Language   | Extensions                    | Notes                                                          |
| ---------- | ----------------------------- | -------------------------------------------------------------- |
| JavaScript | `.js`, `.jsx`, `.mjs`, `.cjs` | ES modules and CommonJS. JSX is parsed.                        |
| TypeScript | `.ts`, `.tsx`, `.mts`, `.cts` | Type-only imports are recorded. No type checking is performed. |

Other files, such as Markdown, JSON, CSS, and images, are inventoried and appear in the file tree and Architecture mode, but they are not parsed. Vue, Svelte, Astro, and MDX single-file components are not parsed.

## Module systems and resolution

| Syntax                                                                    | Result                                                                |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `import x from "./y"`, `import type`, `export … from`, `export *`         | Verified `imports` / `re-exports` edges with source evidence.         |
| `import("./y")` with a string literal                                     | Verified `dynamic-imports` edge.                                      |
| `import(variable)`                                                        | `dynamic-import-nonliteral` diagnostic. Not followed.                 |
| `const x = require("./y")`, `const { a } = require("./y")`                | Verified `imports` edge with named bindings for call resolution.      |
| `require("./y").member`, `require("debug")("app")`, bare `require("./y")` | Verified `imports` edge.                                              |
| `module.exports = …`, `exports.name = …`                                  | Exports are recorded.                                                 |
| `module.exports = require("./lib")` re-export chains                      | The import is recorded; calls through the chain are **not** resolved. |

Resolution order:

1. Relative paths, with extension and `index` file lookup, including `".."` and trailing-slash forms.
2. TypeScript `compilerOptions.baseUrl` and `paths` from `tsconfig*.json` files. The most specific pattern wins. `extends` chains are **not** followed.
3. Workspace package names from npm/Yarn `workspaces` or `pnpm-workspace.yaml`.
4. Anything else is an external package (`external:<name>`). External packages are never opened or read.

A relative, alias, or workspace import that does not resolve becomes an unresolved reference with a `module-unresolved` diagnostic.

A bare workspace package import (`import "@acme/ui"`) tries the package's `module`, `main`, and `types` fields, then `src/index` and `index`. A subpath import (`@acme/ui/button`) resolves relative to the package directory. The `package.json` `exports` map is not interpreted yet, and relative imports of a directory (`require("./lib")`) use only `index` files, not a nested `package.json`.

## Declarations and calls

Extracted declarations: functions (including arrow functions and function expressions assigned to variables), classes, class methods, accessors, constructors, interfaces, and type aliases.

Resolved calls (verified):

- calls to a unique function declared in the same module, such as `calculateTotal(cart)`;
- calls to an imported binding, such as `import { getCart } from "./cart"; getCart(id)`, including renamed and re-exported bindings;
- `this.method()` inside a class;
- class `extends` relationships.

Not resolved, reported as `call-unsupported` instead: property calls other than `this.method()` (`db.query()`, `console.info()`), calls into external packages, calls through computed or dynamic expressions, and dependency injection. A call to an imported name that the target module does not export, or to a name with several local declarations, is an unresolved `calls` edge.

## Frameworks

| Framework | Detected when                       | What is added                                                                                                                                                                                                                                    |
| --------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Next.js   | A manifest depends on `next`        | App Router `route.{js,ts,mjs,…}` files under `app/` or `src/app/`, with handlers exported as `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, or `OPTIONS`; Pages API files under `pages/api/` (method `ANY`).                                   |
| Express   | A manifest depends on `express`     | `app.get("/path", handler)` style calls on a receiver created in the same file by `express()`, `express.Router()`, or a `Router()` imported with `import { Router } from "express"`, for the same seven HTTP methods with a string literal path. |
| React     | A manifest depends on `react`       | Framework detection only. Components are analyzed as ordinary functions.                                                                                                                                                                         |
| Node.js   | Any manifest or JS/TS source exists | Framework detection (inferred) and `package.json` entry points.                                                                                                                                                                                  |

Next.js details:

- Routes are matched relative to the repository root and to every workspace package that depends on `next`, so `apps/web/app/api/users/route.ts` becomes `/api/users`.
- Route groups such as `(marketing)` are dropped from paths. `[id]` becomes `:id`, and `[...slug]` becomes `*slug`.
- Handlers re-exported with `export { handler as GET }` or `export { GET } from "./handlers"` are recognized.
- Route relationships are **inferred**, because they come from a framework convention.

Express details:

- Handlers passed by name resolve to the local or imported declaration. A name that resolves nowhere attaches the route to its module and records a `route-handler-unresolved` diagnostic.
- `app.use`, `app.all`, `app.route("/x").get(…)`, routers created in another file, and custom wrappers are not recognized.

Not supported in this release: NestJS, Fastify, Koa, Hono, Remix, SvelteKit, Nuxt, Angular, and Vue. Contributions that add conventions with fixtures are welcome. See [Extension development](extension-development.md).

## Package managers and monorepos

npm, pnpm, Yarn, and Bun are detected from manifests and lockfiles. Workspaces are discovered from the root `package.json` `workspaces` field (array or object form) and from `pnpm-workspace.yaml`. Lockfiles are never executed or installed.

## Onboarding signals

The onboarding guide lists modules that directly import one of these packages as data access: `prisma`, `@prisma/client`, `drizzle-orm`, `knex`, `mongoose`, `typeorm`, `pg`, `postgres`, `mysql`, `mysql2`, `better-sqlite3`, `sqlite3`, `sequelize`, `kysely`, `ioredis`, `redis`, and `mongodb`. Recognized configuration files are `package.json`, `pnpm-workspace.yaml`, `tsconfig*.json`, and Next.js, Vite, ESLint, Vitest, and Playwright configs.
