# CLI and repository import

The CLI package is currently verified from a local npm tarball and is not published. The intended post-release entry points are:

```text
npx insiderepo
npx insiderepo .
npx insiderepo /path/to/repository
npx insiderepo https://github.com/owner/repository
```

## Commands

- `insiderepo [repository]` and `insiderepo open [repository]` validate/import the repository, start the production application on loopback, analyze with progress, optionally print statistics, open the workspace unless `--no-open` is set, and remain active until interrupted.
- `insiderepo analyze [repository]` writes the versioned graph to stdout or `--output`.
- `insiderepo export [repository] --output graph.json` is the explicit file-export workflow.
- `--exclude <pattern>` is repeatable and applies gitignore-style scanner rules. `--ref <revision>` and `--timeout <seconds>` apply to public GitHub imports. `--port` and `--no-open` apply to workspace launch.

Run `insiderepo --help`, `insiderepo <command> --help`, and `insiderepo --version` for authoritative installed-package information.

## Local lifecycle

The server binds to `127.0.0.1`; there is no public-interface flag. The child process runs from package-owned application files, not the analyzed repository. The CLI waits for readiness, displays analysis progress, and opens the encoded `/workspace?repository=…` URL. SIGINT and SIGTERM cancel active work, stop the server, and remove imported temporary data.

## Public GitHub import

Only canonical `https://github.com/owner/repository` URLs are accepted. Private authentication is not implemented. Archives come from `codeload.github.com` with redirects disabled. The default import timeout is 30 seconds. Compressed data is limited to 30 MB; extraction is limited to 150 MB, 25,000 entries, and depth 80. Archive traversal, absolute paths, symbolic links, hard links, and special records are rejected. A selected branch, tag, or commit is validated and encoded as URL data, never interpreted by a shell.

The import directory is process-owned temporary storage. It is removed after one-shot analysis/export and after the interactive server exits. Repository scripts, hooks, package managers, modules, and application code are never executed.

## Packaging and versioning

`packages/cli/package.json` is the package/version source of truth, and the built CLI reads that version. `pnpm --filter insiderepo build` builds the Next.js standalone application, bundles runtime dependencies into the CLI, copies static assets and the demo, and produces `packages/cli/dist`.

`pnpm package:test` runs the release-shaped local verification: build, `npm pack` without publication, install into a fresh temporary directory, invoke the installed executable, analyze a fixture, validate its graph, and clean up.
