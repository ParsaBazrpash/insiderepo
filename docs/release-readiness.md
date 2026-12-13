# Phase 10 release-readiness audit

Audit date: 2026-12-13. Candidate: `insiderepo@0.1.0-rc.1`. Nothing was published or deployed.

## Decision

The npm release candidate is locally release-shaped, but it is **not yet approved for public release**. The remaining release gates are external or CI-backed: observe the new Windows/macOS/Node 24/26 package jobs passing, repeat the already-passing local validation and browser suites on the final release commit, complete the protected npm environment setup, and obtain product-owner approval. Public website deployment is separately blocked because this repository has no public-site target.

## Package verification

| Check                       | Result              | Evidence or remaining gate                                                                                                                                                                                                                                                     |
| --------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| npm name                    | Pass, point in time | `npm view insiderepo --json` returned registry `E404` on 2026-12-13. Repeat immediately before publishing; availability is not reserved.                                                                                                                                       |
| Metadata                    | Pass                | Unscoped name, SemVer prerelease, description, keywords, author, MIT license, repository subdirectory, homepage, bugs URL, Node engine, public access, registry, and provenance are declared in `packages/cli/package.json`.                                                   |
| CLI executable              | Pass                | `bin.insiderepo` points to executable `dist/index.js`; the build begins with `#!/usr/bin/env node`; installed `--version` and `--help` passed.                                                                                                                                 |
| Contents                    | Pass                | `files` is an allowlist. Dry run: 1,921 entries, about 9.5 MB packed and 47.1 MB unpacked (including notices). No source maps, declarations, test directories, `.env` files, build cache, or CLI sources are allowed by the package test.                                      |
| Local install/use/uninstall | Pass                | `pnpm package:test` packed with lifecycle scripts disabled, installed with `--ignore-scripts`, ran version/help, analyzed five fixtures, checked errors, launched the workspace, tested the loopback guard and shutdown, uninstalled, and verified the executable was removed. |
| Platforms                   | Pending CI          | Linux Node 22 is the full-validation job. CI now adds macOS Node 22, Windows Node 22, and Linux Node 24/26 package tests. These jobs must be observed passing on the release commit before publishing.                                                                         |
| Node compatibility          | Partial pass        | The package requires `>=22`, is compiled for Node 22, and passed locally on Node 23.11. CI covers the supported even releases 22, 24, and 26. Node 20 is intentionally unsupported.                                                                                            |

## Dependency, license, and security report

`pnpm audit --prod --json` queried the npm advisory service on 2026-12-13 and reported 99 production/optional dependencies with **0 info, low, moderate, high, or critical vulnerabilities**. This is time-sensitive and must be rerun on the final lockfile.

The generated `packages/cli/THIRD_PARTY_NOTICES.md` inventories 42 bundled runtime packages and includes the license texts shipped by installed dependencies. Declared identifiers are MIT, Apache-2.0, ISC, BSD-3-Clause, EPL-2.0, CC-BY-4.0, and BlueOak-1.0.0. No dependency had an undeclared identifier. `client-only` and `ignore` declare MIT but do not ship separate license files; their metadata is recorded. This is an engineering inventory, not legal advice; a maintainer should approve EPL-2.0 and CC-BY-4.0 obligations before release.

The package build regenerates notices from the installed dependency graph, and the package allowlist includes the result. Optional native Sharp packages are deliberately excluded from both the application package and the notice generator because InsideRepo disables Next.js image optimization.

## Advertised-capability audit

| Advertised capability                                                   | Verification status                                                                                                                                                                    |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JS/TS static analysis, evidence, confidence, imports, calls, routes     | Covered by analyzer/unit fixtures and the installed-package fixture suite. Unsupported dynamic behavior remains explicitly documented.                                                 |
| Impact, paths, cycles, search, onboarding, revision comparison, exports | Covered by graph/unit tests, demos, and browser journeys described in `TESTING.md`; final `pnpm validate` and `pnpm e2e` are release gates.                                            |
| Never executes analyzed code                                            | Architecture and security review pass: repository content is read as bounded data; revision snapshots use object reads rather than checkout/archive filters.                           |
| Local-only workspace and no telemetry                                   | Package test verifies loopback launch and rejects a non-loopback Host. CSP and loopback request guards are unit tested. GitHub import is the only user-requested product network path. |
| Public GitHub import                                                    | Implemented with bounded download/extraction. The release checklist still requires live public/tag/missing/cancellation checks because they need network behavior.                     |
| macOS/Linux/Windows                                                     | macOS passed locally and Linux is established in CI. Windows support must not be advertised as verified until the new job passes.                                                      |
| Public website                                                          | Not ready. `apps/web` is the loopback product, not a deployable public site. See the blocker below.                                                                                    |

## Release blockers

1. The new Windows Node 22, macOS Node 22, and Linux Node 24/26 compatibility jobs have not yet been observed on GitHub Actions.
2. `pnpm validate` and `pnpm e2e` pass locally after these Phase 10 changes (94 unit tests; 9 browser journeys passed and 1 intentionally skipped). They must also pass on the final release commit in CI.
3. The `npm-release` GitHub environment, required reviewers, branch restriction, first-publish token, private vulnerability reporting, and npm account 2FA are repository/account settings that cannot be verified from this checkout.
4. Product-owner approval to publish is intentionally absent.
5. A public website cannot be deployed truthfully from `apps/web`: analysis endpoints reject non-loopback hosts, while the public landing interaction routes into the workspace. Build a separate static site or explicit restricted public mode first.

## Exact release commands

Run these only after every blocker except explicit approval is cleared. The commands do not constitute approval.

### 1. Publish the npm package

```bash
npm view insiderepo --json
gh workflow run release.yml -f version=0.1.0-rc.1 -f dist-tag=next \
  -f dry-run=true -f authentication=token
gh run watch --exit-status

# Inspect and install the downloaded npm-package artifact, then request approval:
gh workflow run release.yml -f version=0.1.0-rc.1 -f dist-tag=next \
  -f dry-run=false -f authentication=token
gh run watch --exit-status
```

For later releases, configure npm trusted publishing and replace `authentication=token` with `authentication=trusted-publishing`.

### 2. Create the GitHub release

```bash
git tag -a v0.1.0-rc.1 -m "InsideRepo 0.1.0-rc.1"
git push origin v0.1.0-rc.1
gh release create v0.1.0-rc.1 --prerelease \
  --title "InsideRepo 0.1.0-rc.1" \
  --notes-file docs/release-notes/0.1.0-rc.1.md
```

### 3. Deploy the public website

No safe command exists yet. Once `@insiderepo/site` is implemented and a Vercel project and hostname are approved, the intended contract is:

```bash
pnpm --filter @insiderepo/site build
npx vercel link --project insiderepo
npx vercel deploy --prod
curl --fail --show-error --location https://<public-host>/
```

Do not substitute `@insiderepo/web`; that would deploy a broken or insecure product boundary.

### 4. Verify the published package

```bash
npm view insiderepo@next version engines bin dist.integrity dist.tarball
npm exec --yes --package=insiderepo@next -- insiderepo --version

release_verify_dir="$(mktemp -d)"
cd "$release_verify_dir"
npm init --yes
npm install --ignore-scripts insiderepo@next
npx insiderepo --version
npx insiderepo analyze /absolute/path/to/js-or-ts-fixture > graph.json
node -e 'const g=require("./graph.json"); if(g.schemaVersion!=="1.0.0" || g.statistics.analyzedFiles<1) process.exit(1)'
npm uninstall insiderepo
test ! -e node_modules/.bin/insiderepo
```

## Rollback

Published versions are immutable and cannot be reused. For a bad release:

```bash
npm deprecate insiderepo@0.1.0-rc.1 "Deprecated: use <fixed-version>"
npm dist-tag add insiderepo@<previous-good-version> next
```

Publish a fixed, incremented version and amend the GitHub release. Unpublish only as a last resort within npm policy; it does not make the version reusable. If credentials are involved, revoke the token immediately, remove the GitHub secret, review npm access logs and maintainers, and rotate any related credentials.
