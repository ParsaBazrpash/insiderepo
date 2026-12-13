# InsideRepo documentation

InsideRepo turns a JavaScript or TypeScript repository into an interactive, evidence-backed architecture map on your own machine, without running the repository's code.

## Use InsideRepo

| Guide                                                     | What it covers                                                                    |
| --------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [Getting started](getting-started.md)                     | A first ten-minute session with the bundled demo repository                       |
| [Installation](installation.md)                           | Requirements, source install, local tarball install, and the upcoming npm package |
| [CLI reference](CLI.md)                                   | Commands, options, exit codes, output streams, and safety limits                  |
| [Repository analysis](repository-analysis.md)             | What is analyzed, exclusions, limits, confidence, and the graph JSON              |
| [Graph navigation](graph-navigation.md)                   | Modes, the inspector, search, filters, keyboard shortcuts, and exports            |
| [Supported frameworks](supported-frameworks.md)           | Exact language, module, resolution, and framework rules                           |
| [Privacy](privacy.md)                                     | What stays local, the single network request, and the threat model                |
| [Troubleshooting](troubleshooting.md)                     | Common errors, their causes, and fixes, plus known limitations                    |
| [FAQ](faq.md)                                             | Short answers to common questions                                                 |
| [Reproducible demos](demos/README.md)                     | Real output for architecture, dependencies, impact, call paths, and cycles        |
| [Five public repositories](demos/popular-repositories.md) | Pinned architecture breakdowns of Express, Axios, Zod, Commander.js, and Chalk    |

## Build and extend InsideRepo

| Guide                                               | What it covers                                                      |
| --------------------------------------------------- | ------------------------------------------------------------------- |
| [Contributing](../CONTRIBUTING.md)                  | Setup, quality gates, pull request expectations                     |
| [Architecture](../ARCHITECTURE.md)                  | Workspaces, boundaries, pipeline, and technology decisions          |
| [Static analysis reference](STATIC_ANALYSIS.md)     | Extracted facts, graph schema, confidence, and query APIs           |
| [Extension development](extension-development.md)   | Adding framework conventions, language adapters, queries, views     |
| [Testing strategy](../TESTING.md)                   | Test layers, fixtures, browser and accessibility checks             |
| [Performance](PERFORMANCE.md)                       | Benchmark method and measured results                               |
| [Pre-release audit](AUDIT.md)                       | Security, correctness, and performance findings fixed before launch |
| [Phase 10 release readiness](release-readiness.md)  | Package, platform, license, security, blocker, and command audit    |
| [Releasing](releasing.md)                           | Versioning, release workflow, approvals, and the checklist          |
| [Release notes](release-notes/0.1.0-rc.1.md)        | What is in `0.1.0-rc.1`, where it was verified, and its limits      |
| [Good first issues](community/good-first-issues.md) | Real, scoped tasks for new contributors                             |

Product scope and design principles are in [PRODUCT.md](../PRODUCT.md) and [DESIGN.md](../DESIGN.md). Security reporting is in [SECURITY.md](../SECURITY.md), and community standards are in the [Code of Conduct](../CODE_OF_CONDUCT.md). Unposted launch announcement drafts, which need maintainer approval, are in [launch/drafts.md](launch/drafts.md).
