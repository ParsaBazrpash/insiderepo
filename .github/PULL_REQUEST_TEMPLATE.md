## What and why

<!-- The problem this solves and the approach. Link the issue: "Fixes #123". -->

## How it was verified

<!-- Commands you ran and their results. Paste failures honestly. -->

- [ ] `pnpm validate`
- [ ] `pnpm e2e` (if the web app changed)
- [ ] `pnpm demos` re-run and committed (if analysis output changed)

## Checklist

- [ ] Tests cover the behaviour change. Analyzer changes include a minimal fixture with evidence assertions.
- [ ] No analyzed repository code is executed, imported, or installed, and no network access or telemetry was added.
- [ ] New relationships carry a confidence, a provenance, and source evidence.
- [ ] User-visible behaviour and limitations are documented, and `CHANGELOG.md` (`Unreleased`) is updated.
- [ ] `ANALYSIS_VERSION` was bumped if the same repository can now produce different facts.
- [ ] Screenshots are attached for visual changes, and keyboard access and contrast were checked.

## Tradeoffs and follow-ups

<!-- Anything left out on purpose, known limitations, or follow-up issues. -->
