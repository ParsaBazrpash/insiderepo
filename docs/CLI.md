# CLI and repository import

The CLI package is verified from a local npm tarball and is **not published yet**. Until it is, run the built CLI from a source checkout (`node packages/cli/dist/index.js …`) or [install a local tarball](installation.md#install-a-local-tarball). The release candidate will be published under the `next` dist-tag, so the intended entry points are:

```text
npx insiderepo@next
npx insiderepo@next .
npx insiderepo@next /path/to/repository
npx insiderepo@next https://github.com/owner/repository
```

Use the explicit `@next` tag for release candidates so the command always resolves to the newest one.

## Commands

- `insiderepo [repository]` and `insiderepo open [repository]` validate or import the repository, start the production application on loopback, analyze with progress, optionally print statistics, open the workspace unless `--no-open` is set, and stay active until interrupted.
- `insiderepo analyze [repository]` writes the versioned graph to stdout, or to `--output`.
- `insiderepo export [repository] --output graph.json` is the explicit file-export workflow.
- `--exclude <pattern>` is repeatable and applies gitignore-style scanner rules. `--ref <revision>` and `--timeout <seconds>` apply only to public GitHub imports; `--ref` with a local path is an error. `--port` and `--no-open` apply to workspace launch. `--stats` prints file, line, symbol, dependency, and unresolved-reference counts to stderr.

Run `insiderepo --help`, `insiderepo <command> --help`, and `insiderepo --version` for authoritative installed-package information.

### Output and exit codes

Graph JSON is the only thing written to stdout, so `insiderepo analyze . > graph.json` is safe. Progress, statistics, and errors go to stderr. On an interactive terminal progress redraws a single status line; when stderr is redirected, one line is printed per phase.

| Exit code | Meaning                                                                               |
| --------- | ------------------------------------------------------------------------------------- |
| 0         | Success, including stopping the workspace with Ctrl+C                                 |
| 1         | Invalid input, unavailable repository, size limit, timeout, port conflict, or failure |
| 130       | Analysis or import interrupted with Ctrl+C or SIGTERM before it finished              |

## Local lifecycle

1. The repository argument is canonicalized and checked as a readable directory, or imported from GitHub.
2. A loopback port is selected. With the default port, up to 20 consecutive ports are tried; an explicit `--port` that is occupied fails with a clear message.
3. The bundled Next.js standalone server starts from package-owned files (never from the analyzed repository) with `HOSTNAME=127.0.0.1`. There is no public-interface flag.
4. The repository is analyzed in the CLI process with terminal progress. Errors surface in the terminal before any browser opens.
5. The browser opens the URL-encoded `/workspace?repository=…` address. If no browser can be launched, the CLI prints the URL and keeps running.
6. SIGINT or SIGTERM cancels active work, stops the server (SIGTERM, then SIGKILL after five seconds), and removes imported temporary data. A second Ctrl+C falls through to Node's immediate exit.

The workspace re-runs analysis in the server so it can stream source previews; the CLI's run validates the repository and produces terminal statistics. Persistent caching to avoid this second pass is tracked in `TASKS.md`.

The local API answers only requests whose `Host` header is a loopback name (`127.0.0.1`, `localhost`, or `[::1]`) and whose `Origin`, when present, matches it exactly. Cross-site fetch metadata and `X-Forwarded-Host` are not trusted. This prevents ordinary cross-origin pages and DNS-rebinding pages from reading local repositories through the server.

## Public GitHub import

Only canonical `https://github.com/owner/repository` URLs are accepted (an optional `.git` suffix is allowed). Credentials, ports, query strings, fragments, extra path segments, and non-HTTPS schemes are rejected. Private authentication is not implemented.

Archives come only from `https://codeload.github.com/<owner>/<repository>/tar.gz/<revision>` with redirects disabled, so user input cannot steer requests to another host. A selected branch, tag, or commit is validated against Git reference rules, URL-encoded per path segment, and never interpreted by a shell. GitHub's 404 response cannot distinguish a missing repository from a missing revision or a private repository, and the error says so.

| Limit               | Default                             |
| ------------------- | ----------------------------------- |
| Import timeout      | 30 seconds (`--timeout`, up to 600) |
| Compressed download | 30 MB                               |
| Extracted size      | 150 MB                              |
| Archive entries     | 25,000                              |
| Directory depth     | 80                                  |

Absolute and `..` traversal paths abort the import. Symbolic links, hard links, device files, and FIFOs are skipped and never written to disk. The import directory is a process-owned `insiderepo-github-*` folder under the system temporary directory. It is removed after one-shot analysis or export, after cancellation, timeout, or failure, and when the interactive server stops. Repository scripts, hooks, package managers, modules, and application code are never executed.

When the interactive workspace shows a GitHub import, the CLI passes the snapshot location and its `github.com/owner/repository@revision` label to its own server process through the environment. Request input cannot forge that label.

## Packaging and versioning

`packages/cli/package.json` is the package and version source of truth; the built CLI reads that version. `pnpm --filter insiderepo build` builds the Next.js standalone application, bundles CLI runtime dependencies into `dist/index.js`, and copies the application, static assets, and demo fixture into `packages/cli/dist`.

npm tarballs do not preserve symbolic links, and pnpm's isolated `node_modules` layout depends on them. The packaging step therefore copies application files without `node_modules` and hoists the traced runtime packages into one flat `dist/app/node_modules`. It fails the build if two versions of one package would collide. The platform-specific `sharp` image binaries are omitted, because the UI does not use `next/image` and sets `images.unoptimized`. This keeps the tarball platform-neutral.

`pnpm package:test` runs the release-shaped local verification:

- Build the package, then `npm pack --ignore-scripts` without publishing, and check tarball contents.
- Install the tarball into a fresh temporary directory and run the installed `.bin/insiderepo` symlink.
- Check `--version` and `--help`.
- Export and analyze several fixtures, with statistics and exclusions.
- Check failures for a missing path, a malformed URL, a missing required option, an invalid port, and an occupied explicit port.
- Launch `open --no-open` and load the workspace page.
- Call the analysis API, and confirm a request with a DNS-rebinding `Host` header gets HTTP 403.
- Stop the launch with SIGINT and confirm exit code 0 and that the port is released.

Pass `--skip-build` to reuse an existing build.

The current version is `0.1.0-rc.1`. Releases are published only by the manually triggered, approval-gated workflow described in [Releasing](releasing.md).
