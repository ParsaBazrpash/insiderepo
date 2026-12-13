# InsideRepo developer-relations launch kit

Status: prepared on 2026-12-13. **Nothing in this document has been published.** Every post, listing, paid placement, repository-setting change, and outreach message requires maintainer approval.

## Positioning

**One sentence:** InsideRepo turns JavaScript and TypeScript repositories into local, interactive, evidence-backed architecture maps without executing the repository's code.

**Who it helps:** developers onboarding to unfamiliar codebases, maintainers reviewing risky changes, and teams untangling module dependencies.

**Three proof points:**

1. Every discovered relationship carries a source location and a confidence: verified, inferred, or unresolved.
2. Analysis is deterministic and local. Repository scripts, dependencies, builds, modules, hooks, and filters are not executed.
3. The product connects architecture exploration to practical questions: what depends on this file, which static call paths are discoverable, where are the cycles, and what changed between Git revisions?

**Honest boundaries:** JavaScript/TypeScript only; static relationships are not runtime traces; dynamic dispatch is deliberately conservative; only documented Next.js and Express conventions receive framework-specific treatment; large views are bounded; Windows remains unverified until its release-commit CI job passes.

Do not describe InsideRepo as AI-powered, a complete program-understanding system, a runtime profiler, a security scanner, or support for languages/frameworks outside the published support table.

## Launch assets

All product imagery is generated from the real production application and the bundled storefront fixture.

| Asset                                                                          | Use                                                  | Facts                                                                                                       |
| ------------------------------------------------------------------------------ | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| [`docs/media/launch-demo.webm`](docs/media/launch-demo.webm)                   | X, LinkedIn, Peerlist, Product Hunt gallery          | Actual 18.160-second recording: architecture expansion → change impact → call paths → cycle view. 1280×720. |
| [`docs/media/insiderepo-demo.png`](docs/media/insiderepo-demo.png)             | GitHub README and platforms that render animated PNG | Reproducible real-product walkthrough.                                                                      |
| [`docs/media/social-preview.png`](docs/media/social-preview.png)               | GitHub social preview and wide link cards            | 1280×640, deterministic brand composition using the real change-impact view.                                |
| [`docs/media/social-preview-square.png`](docs/media/social-preview-square.png) | Square social/gallery card                           | 1080×1080.                                                                                                  |
| [`docs/media/architecture.png`](docs/media/architecture.png)                   | Architecture exploration                             | 1440×900.                                                                                                   |
| [`docs/media/change-impact.png`](docs/media/change-impact.png)                 | Change-impact story                                  | 1440×900.                                                                                                   |
| [`docs/media/call-paths.png`](docs/media/call-paths.png)                       | Static call-path story                               | 1440×900.                                                                                                   |
| [`docs/media/circular-dependencies.png`](docs/media/circular-dependencies.png) | Cycle-detection story                                | 1440×900.                                                                                                   |
| [`docs/media/onboarding.png`](docs/media/onboarding.png)                       | Onboarding-guide story                               | 1440×900.                                                                                                   |
| [`docs/media/revision-compare.png`](docs/media/revision-compare.png)           | Architecture-diff story                              | 1440×900.                                                                                                   |

Regenerate all media with `pnpm build && pnpm media`. Do not add fake repository names, fabricated metrics, stock UI, or conceptual product screens to launch materials.

GitHub's social-preview setting must be updated manually with `docs/media/social-preview.png` after approval. The repository currently has no description or topics. Recommended settings:

**Description**

```text
Local-first architecture maps for JavaScript and TypeScript repositories, with source evidence, change impact, call paths, cycles, and Git revision comparison.
```

**Topics**

```text
architecture
call-graph
change-impact
circular-dependencies
cli
code-visualization
dependency-graph
developer-tools
express
javascript
local-first
nextjs
open-source
static-analysis
typescript
```

After approval, an authenticated maintainer can apply the text settings with:

```bash
gh repo edit ParsaBazrpash/insiderepo \
  --description "Local-first architecture maps for JavaScript and TypeScript repositories, with source evidence, change impact, call paths, cycles, and Git revision comparison." \
  --homepage "https://insiderepo.vercel.app" \
  --add-topic architecture,call-graph,change-impact,circular-dependencies,cli,code-visualization,dependency-graph,developer-tools,express,javascript,local-first,nextjs,open-source,static-analysis,typescript
```

Upload the social preview in **Repository Settings → General → Social preview**. Do not run either action without approval.

## Reproducible open-source architecture breakdowns

[`docs/demos/popular-repositories.md`](docs/demos/popular-repositories.md) contains fresh, pinned breakdowns of Express 5.1.0, Axios 1.21.1, Zod 4.6.7, Commander.js 14.0.2, and Chalk 6.0.1. The report includes real file/line counts, graph inventories, dependency hubs, cycles, and unresolved diagnostics. Regenerate it with:

```bash
pnpm build
pnpm growth:demos
```

The repositories are examples, not endorsements. Attribute each project, link to its pinned source, never imply the maintainers use InsideRepo, and never use analysis output to criticize a project or its contributors.

## Community rules and launch principles

- Disclose that the founder/maintainer built the project.
- Ask for testing, criticism, or feedback—not stars, votes, likes, reposts, or ranking support.
- Never coordinate votes, use multiple accounts, buy placement without approval, mass-DM strangers, or copy-paste the same post into multiple communities.
- Stagger channels and stay present to answer technical questions.
- Verify each community's rules again on posting day.
- Reddit requires authentic participation and subreddit-specific rule compliance; ask moderators before a promotional post when rules are unclear.
- Product Hunt permits asking people to try the product and leave feedback, but not asking for upvotes or rewarding engagement.
- X prohibits duplicative bulk posting, unsolicited mass replies/DMs, and coordinated metric inflation.
- DEV content must deliver standalone educational value, cite sources, and disclose AI assistance if required by its current guidelines.
- Hacker News explicitly asks users not to paste generated or AI-edited text. The founder must write the Show HN title, body, and comments personally from the factual notes below.
- DevHunt currently offers a free permanent listing and a paid launch week. Any paid option or boost is a paid resource and needs explicit approval; never treat it as organic reach.

Rule references: [Reddit Rules](https://redditinc.com/policies/reddit-rules), [Product Hunt launch promotion](https://help.producthunt.com/en/articles/17734384-5-how-to-promote-your-launch-and-what-to-avoid), [X authenticity](https://help.x.com/en/rules-and-policies/authenticity), [DEV Code of Conduct](https://dev.to/code-of-conduct), [HN guidelines](https://news.ycombinator.com/newsguidelines.html), [Show HN rules](https://news.ycombinator.com/showhn.html), and [DevHunt FAQ](https://devhunt.org/faq).

## Platform materials

All copy below is a draft for human review. Replace `@next` with the stable tag if the stable release is chosen. Do not post before npm installation works from a clean machine.

### LinkedIn

**Asset:** `launch-demo.webm`, with `social-preview.png` as fallback.

```text
I built InsideRepo to make the first hours in an unfamiliar JavaScript or TypeScript codebase less dependent on opening files one by one.

It runs locally and turns a repository into an interactive architecture map: modules and API routes, change impact, static call paths, circular dependencies, onboarding order, and Git revision comparison.

Two constraints shaped the project:

• It never executes the repository being analyzed. No installs, builds, imports, hooks, or telemetry.
• Every relationship links back to source evidence and is labelled verified, inferred, or unresolved. If static analysis cannot prove a target, InsideRepo says so.

The first release candidate is intentionally narrow: JavaScript and TypeScript only, with conservative call resolution and documented Next.js/Express conventions.

If you regularly onboard engineers or review changes in unfamiliar services, I would value a test on a codebase you know well—especially reports of a missing or incorrect relationship.

GitHub: https://github.com/ParsaBazrpash/insiderepo
```

Suggested first comment after posting: link directly to the reproducible five-repository report, not a second promotional ask.

### Reddit

Post to only one relevant subreddit after reading its current rules and, when unclear, obtaining moderator permission. Do not cross-post the same copy. Rewrite the opening for the chosen community and answer every substantive comment.

**Title**

```text
I built a local JS/TS architecture explorer where every dependency edge links to source evidence
```

**Body**

```text
I maintain InsideRepo, an open-source tool for a question I keep hitting in unfamiliar repositories: “what depends on this, and why?”

It statically analyzes JavaScript and TypeScript on your machine and opens an interactive map for modules, API routes, change impact, call paths, cycles, and Git revision comparison. It never installs or executes the target repository, and there is no telemetry.

The unusual part is the evidence model. Relationships are marked verified, inferred from a documented convention, or unresolved, and the inspector links back to file:line:column. Dynamic behavior is not guessed.

I ran the same analyzer against pinned releases of Express, Axios, Zod, Commander.js, and Chalk. For example, the Zod 4.6.7 snapshot found 520 analyzed modules and two resolved module-cycle groups; the report also exposes thousands of unsupported call shapes instead of pretending they were resolved.

Limitations: JS/TS only, static rather than runtime behavior, conservative call resolution, and bounded graph views. This is a release candidate.

Repository and reproducible results: https://github.com/ParsaBazrpash/insiderepo

I would appreciate technical criticism, particularly a minimal example of any edge that is missing, incorrect, or assigned the wrong confidence.
```

Do not include a “please star/upvote” line. If the subreddit prohibits project showcases, contribute a standalone technical write-up instead or skip the channel.

### X

Use the real video on the first post and screenshots only in replies. No unrelated hashtags; no duplicate posting from multiple accounts.

**Post 1 — attach `launch-demo.webm`**

```text
I built InsideRepo: a local architecture explorer for JS/TS repositories.

Change impact, static call paths, API routes, cycles, and Git revision comparison—with source evidence behind every edge.

It never runs the repository or uploads its code.

https://github.com/ParsaBazrpash/insiderepo
```

**Reply 1 — attach `change-impact.png`**

```text
The change-impact view follows direct and transitive dependencies, shows the path connecting them, and identifies related tests. It is potential static impact—not a claim about runtime execution.
```

**Reply 2 — attach `call-paths.png`**

```text
When a call target cannot be resolved conservatively, it stays unresolved. The goal is an inspectable map you can challenge, not a confident-looking guess.
```

### DevHunt

**Name:** InsideRepo

**Tagline:** `Local, evidence-backed architecture maps for JS/TS repos`

**Short description:**

```text
InsideRepo analyzes JavaScript and TypeScript repositories locally and turns supported static relationships into an interactive architecture map. Explore change impact, call paths, cycles, API routes, onboarding order, and Git revision differences—with source evidence and confidence on every edge.
```

**Categories:** Open Source Tools, CLI, Code Visualization, Developer Productivity

**Gallery order:** `social-preview.png`, `launch-demo.webm`, `change-impact.png`, `call-paths.png`, `circular-dependencies.png`.

**Maker note:**

```text
I built InsideRepo for the “where does this change travel?” part of reading an unfamiliar codebase. It is deliberately local and deterministic: analyzed repositories are never executed, and unsupported relationships remain visible as unresolved diagnostics. I would value feedback from developers trying it on repositories they already understand.
```

The free listing can be prepared autonomously, but submission is still publishing. A paid launch or boost requires separate approval.

### Product Hunt

Launch only after the npm package is verified and the website clearly routes public visitors to a working install path.

- **Name:** InsideRepo
- **Tagline:** `Evidence-backed architecture maps for JavaScript and TypeScript`
- **Topics:** Developer Tools, Open Source, GitHub
- **Gallery:** social preview, short demo, change impact, call paths, cycles, onboarding

**Description**

```text
InsideRepo turns JavaScript and TypeScript repositories into interactive architecture maps on your machine. Explore modules and API routes, inspect potential change impact and related tests, follow statically discoverable call paths, find circular dependencies, and compare Git revisions. It never executes the analyzed repository, includes no telemetry, and links relationships back to source evidence.
```

**Maker comment**

```text
I built InsideRepo to shorten the file-by-file archaeology that starts work in an unfamiliar codebase. The design is intentionally conservative: relationships are verified, inferred, or unresolved, and static results are never presented as runtime truth.

This release supports JavaScript and TypeScript, with documented Next.js and Express conventions. I would especially appreciate reports where the map disagrees with a repository you know well; those examples can become regression fixtures.
```

On launch day ask people to try it and comment with feedback. Never ask for upvotes, use a company account, buy engagement, or tie any reward to voting.

### Dev.to

**Title:** `What breaks if I change this file? Building evidence-backed impact analysis for JavaScript repositories`

**Tags:** `javascript`, `typescript`, `opensource`, `devtools`

**Standfirst:**

```text
A practical look at building static change-impact analysis without executing a repository—and why unresolved relationships are a feature, not an embarrassment.
```

**Article structure:**

1. Begin with the developer question, not the product.
2. Define potential static impact versus observed runtime behavior.
3. Walk through `src/lib/money.ts` in the bundled storefront: six direct and seven transitive dependents, two related tests.
4. Explain source evidence, confidence, cycles, and bounded traversal.
5. Show one real-world example from the pinned Express report.
6. Detail false-positive/false-negative boundaries and unsupported call shapes.
7. End with a small reproducible command and invite corrections.

Use original prose, cite the repository and generated reports, include an AI-assistance disclosure if the current DEV policy requires it, and ensure the article teaches the technique even if every InsideRepo link is removed.

### Peerlist

**Project tagline:** `Understand a JS/TS codebase without running it.`

**Project description:**

```text
InsideRepo is an open-source, local-first architecture explorer for JavaScript and TypeScript repositories. It maps supported modules, calls, API routes, cycles, and change impact, and keeps source evidence and confidence attached to each relationship. The analyzed repository is never installed, built, imported, or executed.
```

**Launch update — attach `social-preview-square.png` or `launch-demo.webm`:**

```text
Shipped the first release candidate of InsideRepo. The most useful feedback now is accuracy feedback: try it on a JS/TS repository you know, then point me to a relationship that is missing, wrong, or too confident. The issue form accepts minimal reproductions so fixes can become fixtures.

https://github.com/ParsaBazrpash/insiderepo
```

### Hacker News / Show HN — founder-only factual notes

Do not paste generated copy into HN. HN's current guidelines explicitly prohibit generated or AI-edited submission and comment text. The founder should write the submission personally, in their normal voice, after spending time as a genuine community participant.

Facts available for the founder to verify and choose from:

- Personal problem: rebuilding a mental model of an unfamiliar repository by opening files one by one.
- Demonstrable object: a local CLI and browser workspace people can install and run.
- Technical approach: bounded scanner → TypeScript syntax trees → deterministic module resolution → versioned graph → indexed graph queries → local UI.
- Safety decision: never run target code; Git revisions are read with `git ls-tree` and `git cat-file`, avoiding checkout and smudge filters.
- Trust decision: verified/inferred/unresolved confidence plus `file:line:column` evidence.
- Real measurements: the five pinned repository report and `docs/PERFORMANCE.md`; quote only the exact committed values.
- Useful limitations: JS/TS only, conservative calls, framework conventions are narrow, 260-node view cap, main-thread layout, double analysis on open.
- Feedback request: ask for counterexamples and accuracy reports, not stars or votes.
- Suggested title shape, to be rewritten by the founder: `Show HN: InsideRepo – local architecture maps with source evidence`.

The founder should remain available for the thread, answer criticism directly, and avoid mentioning votes, ranking, or coordinated sharing.

## Ten technical content concepts

|   # | Developer problem                               | Article or demonstration                                                                    | Real proof asset                                       | Natural CTA                                     |
| --: | ----------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------- |
|   1 | “What breaks if I change this file?”            | Build bounded reverse-dependency impact analysis with paths and related tests.              | Storefront money module and `change-impact.png`.       | Reproduce locally and challenge an edge.        |
|   2 | A dependency graph is too large to read         | Progressive architecture expansion and why graph views need hard node budgets.              | 70/140/260-node levels and performance report.         | Share a graph-size failure case.                |
|   3 | Static call graphs overpromise                  | How to report unsupported calls without turning guesses into facts.                         | Express unresolved/unsupported diagnostics.            | Submit a minimal unsupported call shape.        |
|   4 | Local developer tools can expose files          | Hardening a localhost analysis server against DNS rebinding and cross-site requests.        | Request-guard tests and CSP.                           | Review the threat model.                        |
|   5 | Reading Git history can execute code            | Why `git archive`/filters were rejected and how object-only snapshots work.                 | Security audit and revision snapshot implementation.   | Audit another local-first tool.                 |
|   6 | Circular dependencies are lists without context | Use SCCs plus source-backed edges to make cycles actionable.                                | Zod and storefront cycle reports.                      | Run the pinned breakdown generator.             |
|   7 | Onboarding docs drift                           | Generate a deterministic reading order from static connectivity, routes, config, and tests. | Onboarding guide screenshot.                           | Compare it with a maintainer's preferred order. |
|   8 | Framework detection gets hand-wavy              | Separate syntax-verified facts from convention-inferred routes.                             | Next.js and Express confidence examples.               | Propose a convention with a fixture.            |
|   9 | Architecture changes hide in code diffs         | Re-analyze two Git revisions and diff symbols, dependencies, and new cycles.                | `revision-compare.png`.                                | Try it before a risky refactor.                 |
|  10 | Layout algorithms can dominate UX               | The benchmark that moved a 260-node layout from 145 seconds to 1.5 seconds.                 | `docs/PERFORMANCE.md` and reproducible render harness. | Re-run the benchmark on another machine.        |

Every piece must lead with the developer problem, publish enough method to be useful without the product, link primary evidence, state limitations, and avoid turning the conclusion into a star request.

## Approval checklist

- [ ] npm install and clean verification succeed for the published version.
- [ ] Cross-platform release CI is green.
- [ ] Repository description, topics, social preview, and homepage behavior are reviewed.
- [ ] Every quoted count matches committed generated output.
- [ ] Platform rules were rechecked on the day of posting.
- [ ] Founder rewrote HN material personally without AI editing.
- [ ] No post asks for stars, votes, likes, or coordinated amplification.
- [ ] A maintainer is available to answer responses for at least several hours after each post.
- [ ] Paid DevHunt/Product Hunt or advertising spend, if any, has separate explicit approval.
