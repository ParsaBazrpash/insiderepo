# Troubleshooting

Error messages below are quoted from the CLI and the workspace. If your problem is not listed, [open an issue](https://github.com/ParsaBazrpash/insiderepo/issues/new/choose) with the command you ran, the output, and your operating system and Node.js version.

## Installation and startup

**`pnpm install` fails with an engine or version error.** InsideRepo needs Node.js 22 or newer and pnpm 11. Check with `node --version` and `pnpm --version`.

**`Port 3000 is in use; using 3001.`** This is informational. Without `--port`, the CLI tries up to 20 consecutive ports and prints the address it chose.

**`Port 4100 is already in use. Choose another with --port.`** An explicit `--port` is never silently changed. Pick a free port or stop the process that holds it. On macOS and Linux, `lsof -nP -iTCP:4100 -sTCP:LISTEN` shows which process that is.

**`Could not open a browser (…). Open the workspace URL manually.`** The workspace is still running. Copy the `InsideRepo is running at http://127.0.0.1:…` address into a browser. Use `--no-open` to skip the attempt on headless machines.

**Analysis requests fail with HTTP 403.** The local server answers only requests whose `Host` is `127.0.0.1`, `localhost`, or `[::1]`. Open the exact address the CLI printed. Reverse proxies, tunnels, and custom hostnames are refused by design. See [Privacy](privacy.md).

## Repository input

**`The local repository path does not exist, is not a readable directory, or is unavailable.`** Check the path and its permissions. The argument must be a directory, not a file.

**`Only canonical https://github.com/owner/repository URLs are supported.`** Remove `/tree/…` paths, query strings, fragments, credentials, and `www.`. Pass a branch, tag, or commit with `--ref` instead.

**`--ref can only be used with a GitHub repository URL.`** To look at a past revision of a local repository, use **Compare** mode in the workspace, or check out the revision in a separate worktree yourself.

**`GitHub repository or revision not found, or the repository is not public.`** GitHub returns the same response for all three cases. Check the spelling of the repository and the `--ref` value. Private repositories are not supported.

**`The repository archive exceeds the 30 MB download limit.`** (also the 150 MB extracted and 25,000-entry limits) Very large repositories exceed the GitHub import limits. Clone the repository yourself and analyze the local directory, which has higher limits.

**`GitHub repository import timed out.`** The default is 30 seconds. Raise it with `--timeout 120` (maximum 600).

## Analysis results

**Many unresolved references.** Look at the `module-unresolved` diagnostics in the inspector. Common causes:

- Path aliases declared in a `tsconfig` that is reached only through `extends`. Copy the `paths` into the `tsconfig.json` that sits beside the code, or accept the unresolved edges.
- Generated files, such as Prisma clients or GraphQL codegen output, that are not committed or are excluded.
- Imports of non-JavaScript assets (`.css`, `.svg`) through a bundler alias.

**A call I expected is missing from Functions or Call paths.** Only unambiguous identifier calls and `this.method()` calls are resolved. `object.method()`, calls into external packages, and calls through CommonJS re-export chains (`module.exports = require("./lib")`) are reported as `call-unsupported` or unresolved rather than guessed. See [Supported frameworks](supported-frameworks.md#declarations-and-calls).

**My API routes are not detected.** Next.js routes must live under `app/`, `src/app/`, or `pages/api/` of the repository root or of a workspace package that depends on `next`. Express routes must use a receiver created by `express()` or `express.Router()` in the same file, with a literal path string. Custom wrappers and routers created in another file are not recognized.

**Files I care about are missing.** Check whether they are ignored by `.gitignore`, sit in a default-excluded directory such as `dist`, `build`, `coverage`, or `node_modules`, or exceed the 1.5 MB per-file limit. Files skipped by a size limit or safety rule are listed as diagnostics; ignored and excluded files are not.

**The view says "Showing 260 of 1,840".** Views are capped at 70, 140, or 260 nodes, and the most-connected nodes are kept. Use search to narrow the map, expand directories one at a time in Architecture mode, or export the full graph with `insiderepo export`.

## Performance

**Analysis of a large repository is slow or uses a lot of memory.** As a reference, a 10,000-module synthetic repository (442,000 lines) analyzes in about 3.7 seconds with 1.3 GB peak memory on an Apple M4. See [Performance](PERFORMANCE.md). Exclude generated and vendored code with `--exclude`, and close other memory-heavy applications.

**The workspace analyzes twice.** `insiderepo open` analyzes in the CLI to report progress and statistics, and the workspace server analyzes again to serve source previews. Caching is planned. For one-off inspection, `insiderepo analyze` runs only once.

## Windows

Windows has not been verified yet. The CLI uses fixed platform commands to open a browser and normalizes paths to POSIX form internally, but nothing has been tested end-to-end on Windows, and CI runs only on Linux. Reports, and help adding a Windows CI job, are welcome. See the [good first issues](community/good-first-issues.md).

## Known limitations

These are deliberate boundaries or open work in `0.1.0-rc.1`:

- **Static, not runtime.** Impact and call paths describe supported static relationships. Dynamic dispatch, dependency injection, reflection, computed property access, and data flow are not modelled.
- **Narrow call resolution.** Unambiguous identifier calls, imported bindings, and `this.method()` are resolved. Other call shapes produce diagnostics. Calls through CommonJS re-export chains are unresolved.
- **Module resolution gaps.** `tsconfig` `extends` chains, the `package.json` `exports` map, and `package.json` `main` for relative directory imports are not used.
- **Framework coverage.** Next.js route handlers, Pages API, and conventional Express routers only.
- **Bounded views.** At most 260 nodes per view, and source previews for up to 200 files and 2.5 MB per analysis.
- **Main-thread layout.** Graph layout runs on the browser's main thread. With 260 visible nodes the view is ready in about 1.5 seconds on an Apple M4, and the page can stop responding to input for up to about 0.8 seconds of that. See [Performance](PERFORMANCE.md).
- **Double analysis** in `insiderepo open`, as described above.
- **No caching** between runs.
- **Platforms.** Verified on macOS and on Linux in CI. Windows is unverified.
- **GitHub import** is limited to public repositories, a 30 MB download, 150 MB extracted, and 25,000 entries.
- **Content Security Policy** still allows `'unsafe-inline'` scripts for Next.js bootstrap code. A nonce-based policy is planned.
