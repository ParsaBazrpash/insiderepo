# Releasing

Only the `insiderepo` package in `packages/cli` is published. The other workspace packages are private and are bundled into it. Publishing requires explicit approval from the product owner. Nothing is published automatically on push or tag.

## Versioning

InsideRepo follows [semantic versioning](https://semver.org/). `packages/cli/package.json` is the source of truth; the CLI reads its version from there.

| Version shape    | npm dist-tag | When                                                                                  |
| ---------------- | ------------ | ------------------------------------------------------------------------------------- |
| `0.1.0-rc.N`     | `next`       | Release candidates. The workflow refuses `latest`.                                    |
| `0.1.0`, `0.x.y` | `latest`     | Stable releases. Minor versions may change CLI flags and graph output before `1.0.0`. |

Two other versions are independent of the package version:

- `schemaVersion` in graph JSON (`packages/shared`) changes only when the JSON contract changes.
- `ANALYSIS_VERSION` (`packages/analyzer/src/repository-analyzer.ts`) changes whenever the same repository can produce different facts.

## One-time setup (repository owner)

These steps need repository-admin or npm-account access and are not automated:

1. **npm account.** Sign in to npm with two-factor authentication and confirm the `insiderepo` package name is still available (`npm view insiderepo` returns 404 for an unclaimed name).
2. **First-publish token.** Create a granular access token with read and write access limited to `insiderepo`, or to all packages for the first publish because the package does not exist yet. Require 2FA, allow CI bypass only for this token, and give it the shortest practical expiry.
3. **GitHub environment.** Do this before the first non-dry run: if a workflow references an environment that does not exist, GitHub creates it with no protection rules. In _Settings → Environments_, create `npm-release`. Add yourself, and any co-maintainer, as **required reviewers**, enable _Prevent self-review_ if there is more than one maintainer, and restrict deployment branches to `main`.
4. **Secret.** Add the token as the environment secret `NPM_TOKEN` in `npm-release`, not as a repository secret.
5. **Immediately after the first publish.** Configure npm [trusted publishing](https://docs.npmjs.com/trusted-publishers) for GitHub user `ParsaBazrpash`, repository `insiderepo`, workflow `release.yml`, and environment `npm-release`. Allow direct `npm publish`. Run the next release with `authentication=trusted-publishing`, then delete `NPM_TOKEN`, revoke the token, and configure npm to disallow token-based publishing. The publish job uses Node 24, requests `id-token: write`, and emits provenance.

## Release checklist

Before starting the workflow:

- [ ] `main` is green in CI, and the release commit is on `main`.
- [ ] `packages/cli/package.json` `version` is the version to publish.
- [ ] `CHANGELOG.md` has a `## [<version>]` section, which the workflow checks, and `## [Unreleased]` is empty or moved.
- [ ] `docs/release-notes/<version>.md` exists and its limitations match `docs/troubleshooting.md#known-limitations`.
- [ ] `ANALYSIS_VERSION` was bumped if analysis output changed.
- [ ] `pnpm validate` passes locally on a clean install (`pnpm install --frozen-lockfile`).
- [ ] `pnpm e2e` passes (desktop and mobile Chromium, with axe checks).
- [ ] Manual GitHub checks: a public repository, a `--ref` tag, a missing repository, and Ctrl+C during a download.
- [ ] `pnpm demos` and `pnpm media` were re-run if analysis or UI output changed, and the results are committed.
- [ ] README badges, links, and install commands are correct, and every relative Markdown link resolves.
- [ ] No secrets or credentials in the packed tarball (`npm pack --dry-run` in `packages/cli`).
- [ ] The production dependency/security report in [release-readiness.md](release-readiness.md) was regenerated or reviewed against the release lockfile.
- [ ] The package compatibility jobs pass on Linux Node 22/24/26, macOS Node 22, and Windows Node 22.
- [ ] Publish only the tarball built by the workflow. Next.js writes the build machine's absolute checkout path into `dist/app/apps/web/server.js`, so a locally built tarball would expose a local username. The CI build contains only `/home/runner/…`.

## Publishing

1. Run the workflow in dry-run mode first. It installs from the lockfile, runs `pnpm validate`, checks the version, dist-tag, and changelog, packs the tarball, and uploads it with a SHA-256 checksum as the `npm-package` artifact:

   ```bash
   gh workflow run release.yml -f version=0.1.0-rc.1 -f dist-tag=next \
     -f dry-run=true -f authentication=token
   ```

   Or use _Actions → Release → Run workflow_ in the GitHub UI.

2. Download the artifact, install it in a scratch directory, and try it:

   ```bash
   mkdir /tmp/insiderepo-rc && cd /tmp/insiderepo-rc
   npm install --ignore-scripts ./insiderepo-0.1.0-rc.1.tgz
   npx insiderepo --version
   npx insiderepo /path/to/some/repository
   ```

3. For the first release, run the workflow again with `dry-run=false` and `authentication=token`. The publish job waits for a required reviewer, verifies the checksum, and publishes with provenance. For every release after trusted publishing is configured, pass `authentication=trusted-publishing` instead; that path has no npm token.

   ```bash
   gh workflow run release.yml -f version=0.1.0-rc.1 -f dist-tag=next \
     -f dry-run=false -f authentication=token
   ```

4. Tag the released commit and create a GitHub release, marked as a pre-release for release candidates:

   ```bash
   git tag -a v0.1.0-rc.1 -m "InsideRepo 0.1.0-rc.1"
   git push origin v0.1.0-rc.1
   gh release create v0.1.0-rc.1 --prerelease --title "InsideRepo 0.1.0-rc.1" \
     --notes-file docs/release-notes/0.1.0-rc.1.md
   ```

5. Verify the published package from a clean directory:

   ```bash
   npm view insiderepo@next version
   npm view insiderepo@next dist.integrity dist.tarball
   npm exec --yes --package=insiderepo@next -- insiderepo --version
   npm exec --yes --package=insiderepo@next -- insiderepo analyze /path/to/fixture > graph.json
   node -e 'const g=require("./graph.json"); if(g.schemaVersion!=="1.0.0") process.exit(1)'
   ```

6. Open a new empty `## [Unreleased]` section in `CHANGELOG.md` if one is not already there.

## If something goes wrong

- **The workflow fails before publishing.** Nothing was published. Fix the problem on `main` and rerun.
- **A bad version was published.** npm versions cannot be reused. Deprecate it with `npm deprecate insiderepo@<version> "<reason>"`, point the dist-tag at the previous good version with `npm dist-tag add insiderepo@<good> next`, then publish a fixed version. `npm unpublish` is limited to 72 hours and should be a last resort.
- **A token leaked.** Revoke it on npmjs.com immediately, remove the `NPM_TOKEN` secret, and review the package's recent versions.
- **A release introduced a severe regression.** Do not reuse the version. Deprecate it, restore the previous `next`/`latest` dist-tag, publish a fixed version, and add a GitHub release note that points users to the replacement.

## Public website deployment

The repository does not currently contain a deployable public website. `apps/web` is the loopback-only product workspace: its analysis routes intentionally reject non-loopback hosts, while the landing page sends visitors into that workspace. Deploying it to a public host would advertise an interaction that returns `403` and would weaken the product's local-first boundary if the guard were bypassed.

Create a separate static marketing build (or an explicit public mode that removes local-path controls and analysis routes) before running any production deployment command. The expected command contract, once that target exists, is:

```bash
pnpm --filter @insiderepo/site build
npx vercel link --project insiderepo
npx vercel deploy --prod
curl --fail --show-error --location https://<public-host>/
```

These commands are instructions only. Do not run them until the public-site target, hostname, provider project, and deployment approval exist.
