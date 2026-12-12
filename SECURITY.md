# Security policy

## Supported versions

Until the first stable release, security fixes are applied to the latest commit on `main` and shipped in the next release candidate. Older release candidates are not patched.

## Reporting a vulnerability

Do not open a public issue for a suspected vulnerability. Report it privately through [GitHub's private vulnerability reporting](https://github.com/ParsaBazrpash/insiderepo/security/advisories/new) for this repository. Include impact, affected version/commit, reproduction, and any suggested mitigation. Maintainers should acknowledge a complete report within five business days; response and disclosure timing depends on severity and fix complexity.

Reports about analysis that executes, imports, or uploads repository content, the local server answering non-loopback requests, or GitHub import writing outside its temporary directory are treated as security issues. Incorrect or missing graph relationships are ordinary bugs; please use the issue tracker for those.

## Threat model and invariants

Analyzed repositories are untrusted input. InsideRepo must not:

- execute source files, binaries, build scripts, hooks, package-manager commands, or lifecycle scripts;
- dynamically import analyzed modules or deserialize executable data;
- follow symlinks outside the canonical repository root;
- expose arbitrary local files through the local server;
- send repository names, paths, content, graphs, or diagnostics over the network by default;
- render repository-controlled HTML without escaping/sanitization.

Repository access must use canonical, root-relative paths plus file/count/byte/time limits and cancellation. The local server should bind to loopback, use an unguessable session boundary where needed, validate origins, and apply restrictive content security policy. Public GitHub import must defend against redirects, archive traversal, oversized responses, and unsafe cache paths.

The analyzer defaults to 1.5 MB per file, 250 MB of accepted text, 50,000 discovered files, and 50,000 directories. It skips symbolic links unless explicitly enabled; even then, links outside the canonical root, symbolic directories, and links to anything other than a regular file (FIFOs, devices, sockets) are rejected. Default exclusions cover VCS data, dependency/build/generated directories, source maps, minified JavaScript, environment files, credentials, private keys, and common secret formats.

Every repository file the analyzer or server reads (sources, `.gitignore`, `package.json`, `tsconfig.json`, `pnpm-workspace.yaml`, and source previews) goes through one bounded reader. It opens with `O_NOFOLLOW | O_NONBLOCK`, requires a regular file with `fstat`, and never reads more than the limit plus one byte, so a symlinked, FIFO, or device "config file" cannot hang or exhaust memory. `.gitignore` files are capped at 256 KiB. A source file nested deeply enough to overflow the parser's stack produces a `source-too-complex` diagnostic instead of aborting the analysis.

Revision comparison never uses `git archive`, `checkout`, or any command that applies repository configuration to file content. `git archive` runs `filter.<driver>.smudge` commands from the repository's `.git/config`, which is arbitrary code execution; this was confirmed and fixed during the Milestone 6 audit. Snapshots are now built from `git ls-tree` and `git cat-file --batch`, which read object storage only. Only regular blobs with safe relative paths are written, with exclusive-create semantics; symlinks, submodules, `.git` entries, traversal, and control characters are dropped. Every Git process runs with `core.fsmonitor=false`, `protocol.allow=never`, `core.pager=cat`, an environment with all inherited `GIT_*` variables removed, `GIT_TERMINAL_PROMPT=0`, `GIT_NO_LAZY_FETCH=1`, and `GIT_OPTIONAL_LOCKS=0`. Snapshots are limited to 25,000 entries and 150 MB.

The web application sends a Content Security Policy (`default-src 'self'`, `connect-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`) plus `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and same-origin opener and resource policies. `script-src` still allows `'unsafe-inline'` because Next.js inlines its bootstrap scripts; a nonce-based policy is a tracked follow-up. `connect-src 'self'` means even injected script could not send repository content to another origin. Repository-controlled text is rendered through React escaping, and the source viewer's tokenizer uses linear-time patterns and skips highlighting for lines over 2,000 characters. Mermaid and SVG exports strip markup characters and XML-invalid control characters from repository names.

Dependencies are lockfile-pinned and reviewed for necessity. CI receives read-only repository permissions. Secrets belong in ignored environment files and must never enter fixtures, logs, snapshots, or client bundles.

The analysis and comparison endpoints read local directories, so they answer only requests whose `Host` header is a loopback name (`127.0.0.1`, `localhost`, `[::1]`) and whose `Origin`, when present, matches that host exactly. Requests marked `Sec-Fetch-Site: cross-site` are rejected and `X-Forwarded-Host` is ignored. The `Host` check defeats DNS-rebinding pages, whose `Origin` and `Host` both name an attacker domain that resolves to 127.0.0.1. The analysis endpoint returns newline-delimited progress/result messages with `no-store` and `nosniff` headers. Source previews are limited to 200 analyzed files, 160,000 characters per file, and 2.5 MB per response; every preview path is rechecked for repository containment.

Public GitHub input is restricted to canonical HTTPS `github.com/owner/repository` URLs and fetched through GitHub's fixed archive host. Redirects to other hosts are rejected. Optional revisions are validated as Git references and URL-encoded; they are never passed to a shell. Downloads have a 30-second default timeout and are limited to 30 MB; extraction is limited to 150 MB, 25,000 entries, and depth 80. Absolute and traversal paths abort the import; symbolic links, hard links, device entries, and FIFO entries are skipped and never written to disk. Imported repositories live in a process-owned temporary directory that is removed after analysis, cancellation, timeout, or process shutdown. Closing the browser tab cancels an in-flight import. The comparison endpoint refuses remote URLs before resolving them, so it never downloads a repository it will reject.

GitHub import is the only feature that makes a network request, and it runs only when the user enters a GitHub URL. The request goes to `codeload.github.com` and carries only the owner, repository, and revision. No source, path, or graph data is ever uploaded, and there is no telemetry.

The packaged server and `pnpm dev` bind to `127.0.0.1`. The CLI passes GitHub snapshot metadata to its server through the child environment, so request input cannot relabel an arbitrary directory as a GitHub import. The CLI starts Node directly with an argument array from a package-owned directory, never from the analyzed repository. Browser launch also uses fixed platform executables with argument arrays and no shell interpolation.
