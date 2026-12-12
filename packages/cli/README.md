# InsideRepo CLI

InsideRepo is a local-first architecture explorer for JavaScript and TypeScript repositories. It statically analyzes a repository on your machine and opens an interactive architecture map in your browser. Analyzed code is never executed, installed, or built.

> This package is not publicly released yet. After a release, the intended commands are `npx insiderepo`, `npx insiderepo .`, `npx insiderepo /path/to/repository`, and `npx insiderepo https://github.com/owner/repository`.

## Usage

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

The workspace server binds to `127.0.0.1` only and stops on Ctrl+C. Requires Node.js 20.11 or newer.

See the [project repository](https://github.com/ParsaBazrpash/insiderepo) for security and limitation details.
