# InsideRepo

Turn any JavaScript or TypeScript repository into an interactive, evidence-backed architecture map, on your machine, without running its code.

![InsideRepo showing the change impact of a module in a demo repository.](https://raw.githubusercontent.com/ParsaBazrpash/insiderepo/main/docs/media/change-impact.png)

InsideRepo statically analyzes a repository locally and opens a workspace in your browser with:

- architecture, file, module, function, and API-route views;
- change impact with direct and transitive dependents, evidence paths, and related tests;
- static call paths, circular dependency detection, and a deterministic onboarding guide;
- Git revision comparison, indexed search, and Mermaid, SVG, PNG, or JSON export.

Every relationship carries source evidence (`file:line:column`) and a confidence level: verified, inferred from a framework convention, or unresolved.

> **Release candidate.** `0.1.0-rc.1` is the first public version and is published under the `next` tag. Read the [known limitations](https://github.com/ParsaBazrpash/insiderepo/blob/main/docs/troubleshooting.md#known-limitations) before relying on results.

## Usage

Requires **Node.js 22 or newer**.

```bash
npx insiderepo@next                                  # analyze the current directory and open the workspace
npx insiderepo@next /path/to/repository
npx insiderepo@next https://github.com/owner/repository --ref v1.2.3
npx insiderepo@next analyze . > graph.json           # versioned graph JSON on stdout
```

```text
insiderepo [repository] [options]          open the interactive workspace (default)
insiderepo open [repository] [options]     same as above
insiderepo analyze [repository] [options]  print the versioned graph JSON to stdout
insiderepo export [repository] -o <file>   write the graph JSON to a file
```

`repository` is a local directory (default `.`) or a public `https://github.com/owner/repository` URL.

| Option                    | Applies to      | Purpose                                            |
| ------------------------- | --------------- | -------------------------------------------------- |
| `-p, --port <port>`       | open            | Loopback port; default 3000, or the next free port |
| `--no-open`               | open            | Do not launch a browser                            |
| `-x, --exclude <pattern>` | all             | Repeatable gitignore-style exclusion               |
| `--ref <revision>`        | GitHub URLs     | Branch, tag, or commit to import                   |
| `--timeout <seconds>`     | GitHub URLs     | Import timeout (default 30, maximum 600)           |
| `--stats`                 | all             | Print analysis statistics to stderr                |
| `--progress`              | analyze, export | Print progress to stderr (always on for open)      |
| `-o, --output <file>`     | analyze, export | Destination file (required for export)             |
| `-v, --version`           |                 | Print the version                                  |
| `-h, --help`              |                 | Show help                                          |

Exit codes: `0` on success (including stopping the workspace with Ctrl+C), `1` on invalid input or failure, and `130` when analysis is interrupted.

## Supported code

JavaScript (`.js`, `.jsx`, `.mjs`, `.cjs`) and TypeScript (`.ts`, `.tsx`, `.mts`, `.cts`), with ES modules, CommonJS, TypeScript `paths`, and npm, pnpm, Yarn, and Bun workspaces. Next.js route handlers and conventional Express routes are recognized. Other languages are not analyzed.

## Privacy and safety

- Analyzed repositories are never executed, installed, built, or imported.
- The workspace server binds to `127.0.0.1` and rejects non-loopback `Host` and `Origin` headers.
- There is no telemetry. The only network request is the GitHub archive download you ask for.
- GitHub imports are bounded (30 MB download, 150 MB extracted) and deleted when the command ends.

## Links

- [Documentation](https://github.com/ParsaBazrpash/insiderepo/tree/main/docs)
- [CLI reference](https://github.com/ParsaBazrpash/insiderepo/blob/main/docs/CLI.md)
- [Security policy](https://github.com/ParsaBazrpash/insiderepo/blob/main/SECURITY.md)
- [Changelog](https://github.com/ParsaBazrpash/insiderepo/blob/main/CHANGELOG.md)
- [Issues](https://github.com/ParsaBazrpash/insiderepo/issues)

MIT licensed.

Third-party runtime licenses and notices are included in `THIRD_PARTY_NOTICES.md` in the npm package.
