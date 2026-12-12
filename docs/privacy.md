# Privacy

InsideRepo is built to be used on code you cannot share. This page explains, in plain terms, what it reads, what it stores, and what it sends. The engineering threat model is in [SECURITY.md](../SECURITY.md).

## Summary

- Your source code never leaves your machine.
- InsideRepo never executes, installs, builds, or imports the repository it analyzes.
- There is no telemetry, analytics, crash reporting, or update check.
- No AI service or remote API is used to produce any result.
- The only outbound network request is the GitHub archive download you explicitly ask for.

## What is read

InsideRepo reads files inside the repository you choose, as plain text, through a bounded reader that refuses symbolic links outside the repository, FIFOs, devices, and oversized files. It skips by default:

- dependency, build, coverage, and cache directories (`node_modules`, `dist`, `.next`, and similar);
- version-control metadata (`.git`);
- environment files (`.env`, `.env.*`), credentials, private keys, and common secret formats;
- minified bundles, source maps, and binary files;
- anything matched by the repository's `.gitignore` files or by your `--exclude` patterns.

For revision comparison, Git objects are read with `git ls-tree` and `git cat-file`. These commands do not run repository hooks, filters, or `fsmonitor` commands.

## What is stored

Nothing is written to the analyzed repository. Results are held in memory by the CLI and the local workspace server and disappear when you stop them.

Temporary files are created only in two cases, and both are deleted automatically:

| When                          | Where                                                  | Removed                                                                        |
| ----------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------ |
| Public GitHub import          | `insiderepo-github-*` under the OS temporary directory | After analysis or export, on cancellation or failure, or when the server stops |
| Local Git revision comparison | `insiderepo-rev-*` under the OS temporary directory    | As soon as each revision is analyzed, including on failure                     |

Graph files exist only when you ask for one with `insiderepo analyze … > graph.json`, `insiderepo export`, or **Export diagram**. Those files contain repository paths, symbol names, and source locations, so treat them like the source code itself.

The browser stores only your theme preference, under the local-storage key `insiderepo-theme`.

## What is sent over the network

| Action                                    | Destination                | Data sent                                         |
| ----------------------------------------- | -------------------------- | ------------------------------------------------- |
| Analyzing a local directory               | None                       | Nothing                                           |
| Comparing local Git revisions             | None                       | Nothing                                           |
| Importing `https://github.com/owner/repo` | `codeload.github.com`      | The owner, repository name, and optional revision |
| Opening the workspace                     | `127.0.0.1` (your machine) | Requests to the local server only                 |

The web application's Content Security Policy restricts connections to its own origin (`connect-src 'self'`), so even injected script could not send repository content elsewhere. The workspace server listens on `127.0.0.1` only and rejects requests whose `Host` or `Origin` header is not a loopback address. This blocks other websites, including DNS-rebinding attacks, from reading your repositories through it.

Installing InsideRepo itself, with `pnpm install` from source or `npx insiderepo` once it is published, contacts the npm registry as any package installation does. That traffic concerns InsideRepo's own dependencies and never includes the repositories you analyze.

## Using InsideRepo on sensitive code

- Analyze local directories rather than GitHub imports if repository names are themselves confidential.
- Exclude directories that hold generated secrets or fixtures with `--exclude`.
- Treat exported graph files as confidential.
- Stop the workspace with <kbd>Ctrl</kbd>+<kbd>C</kbd> when you are done. The local server and any temporary data go with it.

If you find a way that InsideRepo reads, stores, or sends more than described here, please report it privately as described in [SECURITY.md](../SECURITY.md).
