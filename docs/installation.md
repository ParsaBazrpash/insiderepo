# Installation

## Requirements

| Requirement | Version                       | Notes                                                                          |
| ----------- | ----------------------------- | ------------------------------------------------------------------------------ |
| Node.js     | 22 or newer                   | Node 20 reached end-of-life; the archive extractor requires Node 22.           |
| pnpm        | 11 (source installs only)     | The exact version is pinned in the root `package.json` `packageManager` field. |
| Git         | Any recent version (optional) | Only needed for revision comparison of local repositories.                     |
| Browser     | A current evergreen browser   | Automated tests run in Chromium on desktop and mobile viewports only.          |

Platform status: macOS is verified locally and Linux runs the full validation suite in CI. Windows package verification is configured but must pass on the release commit before Windows is described as verified; see [Troubleshooting](troubleshooting.md#windows).

## From npm

> [!NOTE]
> The `insiderepo` package is **not published yet**. The first release candidate, `0.1.0-rc.1`, is prepared and waiting for maintainer approval. When it is published to the `next` tag, these commands will work:

```bash
npx insiderepo@next                       # run without installing
npm install --global insiderepo@next      # or install the insiderepo command
insiderepo --version
```

The npm package is self-contained: it bundles the CLI, the production web application, and its runtime dependencies. Installing it runs no lifecycle scripts.

## From source

```bash
git clone https://github.com/ParsaBazrpash/insiderepo.git
cd insiderepo
pnpm install
pnpm build
node packages/cli/dist/index.js --version
node packages/cli/dist/index.js /path/to/repository
```

To make `insiderepo` available on your `PATH` from a source checkout, install a local tarball (next section) rather than linking the workspace package, so you run exactly what would be published.

### Development server

```bash
pnpm dev
```

This starts Next.js with hot reload on `http://127.0.0.1:3000`. Enter an absolute local path or a public GitHub URL on the landing page, or open the bundled demo.

## Install a local tarball

This is the release-shaped install, verified by `pnpm package:test`:

```bash
pnpm build
cd packages/cli
npm pack --ignore-scripts                          # writes insiderepo-0.1.0-rc.1.tgz
npm install --global ./insiderepo-0.1.0-rc.1.tgz
insiderepo --version
```

Uninstall with `npm uninstall --global insiderepo`.

## Verify an installation

```bash
insiderepo --help
insiderepo analyze /path/to/repository --stats > /dev/null
```

The second command prints file, line, symbol, dependency, and unresolved-reference counts to stderr. A non-zero exit code is explained in the [CLI reference](CLI.md#output-and-exit-codes).

## Updating

- **npm:** `npm install --global insiderepo@next` (after release).
- **Source:** `git pull && pnpm install && pnpm build`.

Graphs include `analysisVersion`. Regenerate saved graph JSON after upgrading if you compare graphs across versions.
