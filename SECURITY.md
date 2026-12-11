# Security policy

## Supported versions

Until the first stable release, security fixes are applied to the latest commit on `main` only.

## Reporting a vulnerability

Do not open a public issue for a suspected vulnerability. Use GitHub's private security advisory flow for this repository. Include impact, affected version/commit, reproduction, and any suggested mitigation. Maintainers should acknowledge a complete report within five business days; response and disclosure timing depends on severity and fix complexity.

## Threat model and invariants

Analyzed repositories are untrusted input. InsideRepo must not:

- execute source files, binaries, build scripts, hooks, package-manager commands, or lifecycle scripts;
- dynamically import analyzed modules or deserialize executable data;
- follow symlinks outside the canonical repository root;
- expose arbitrary local files through the local server;
- send repository names, paths, content, graphs, or diagnostics over the network by default;
- render repository-controlled HTML without escaping/sanitization.

Repository access must use canonical, root-relative paths plus file/count/byte/time limits and cancellation. The local server should bind to loopback, use an unguessable session boundary where needed, validate origins, and apply restrictive content security policy. Public GitHub import must defend against redirects, archive traversal, oversized responses, and unsafe cache paths.

The analyzer defaults to 1.5 MB per file, 250 MB of accepted text, and 50,000 discovered files. It skips symbolic links unless explicitly enabled; even then, links outside the canonical root and symbolic directories are rejected. Default exclusions cover VCS data, dependency/build/generated directories, source maps, minified JavaScript, environment files, credentials, private keys, and common secret formats.

Dependencies are lockfile-pinned and reviewed for necessity. CI receives read-only repository permissions. Secrets belong in ignored environment files and must never enter fixtures, logs, snapshots, or client bundles.

The web analysis endpoint accepts same-origin requests only and returns newline-delimited progress/result messages with `no-store` and `nosniff` headers. Source previews are limited to 200 analyzed files, 160,000 characters per file, and 2.5 MB per response; every preview path is rechecked for repository containment.

Public GitHub input is restricted to canonical HTTPS `github.com/owner/repository` URLs and fetched through GitHub's archive host. Downloads are limited to 30 MB, extraction to 150 MB and 25,000 entries, and archive depth to 80. Traversal paths, symbolic links, and hard links are rejected. Imported repositories live in a process-owned temporary directory that is removed after analysis.
