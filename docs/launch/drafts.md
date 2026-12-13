# Launch drafts

> [!IMPORTANT]
> **Drafts only. Nothing here has been posted.** Each post needs the product owner's approval before publishing. Post only after `0.1.0-rc.1` is on npm, or change the install line to the source instructions. Post from a personal account that clearly identifies the author as the maintainer. Do not ask for upvotes, stars, or coordinated engagement, and do not post the same text to many communities at once.

The maintained launch source is now [`MARKETING.md`](../../MARKETING.md). It includes current rule checks, additional platforms, real launch assets, and a 30-day plan in [`GROWTH.md`](../../GROWTH.md). These older drafts remain for history; use the maintained kit for approval.

Every number below comes from [`docs/demos`](../demos/README.md) and [`docs/PERFORMANCE.md`](../PERFORMANCE.md). If the numbers change, update them here before posting.

Assets:

- Animated walkthrough: `https://raw.githubusercontent.com/ParsaBazrpash/insiderepo/main/docs/media/insiderepo-demo.png`
- Screenshots: `docs/media/change-impact.png`, `call-paths.png`, `circular-dependencies.png`, `architecture.png`
- Recording: `docs/media/insiderepo-demo.webm` (convert to MP4 for platforms that need it)

---

## Hacker News (Show HN)

Do not use generated or AI-edited submission text on Hacker News. The current HN guidelines prohibit it. The founder must write the title, submission, and comments personally. Use only the verified factual talking points in [`MARKETING.md`](../../MARKETING.md#hacker-news--show-hn--founder-only-factual-notes), then respond to the discussion in the founder's own words. Never ask for votes.

---

## Reddit

Post to one community at a time and follow each subreddit's self-promotion rules. Suggested communities: r/javascript (check the current self-promotion rules first), r/typescript, r/node, r/nextjs.

**Title:**

```text
I built a local tool that maps JS/TS repo architecture from static analysis — every edge links to the source line that proves it
```

**Body:**

```text
InsideRepo analyzes a JavaScript/TypeScript repository on your machine and opens an interactive map: directories, modules, functions, API routes, change impact, call paths, cycles, and a Git revision diff.

What's different from a plain dependency graph:

- Change impact lists direct and transitive dependents with the import path that connects them, plus related tests.
- Each relationship is marked verified, inferred (framework convention), or unresolved, and links to file:line:column.
- It never runs, installs, or builds the analyzed code, and nothing leaves your machine (no telemetry).

Example from the repo's reproducible demos: in Express 5.1.0, changing lib/utils.js has 7 direct and 115 transitive static dependents.

Limitations: JS/TS only; call resolution is deliberately conservative (property calls like db.query() are reported, not guessed); Windows isn't verified yet; it's a release candidate.

GitHub: https://github.com/ParsaBazrpash/insiderepo
Try it: npx insiderepo@next /path/to/repo

Feedback on wrong or missing relationships is very welcome. There's an issue form for exactly that.
```

---

## LinkedIn

```text
I've released the first public release candidate of InsideRepo, an open-source tool for understanding JavaScript and TypeScript codebases.

Point it at a repository and it builds an interactive architecture map on your machine: modules, functions, API routes, circular dependencies, and the potential impact of changing a file, including the tests that cover it.

Two principles shaped it:
• Privacy: it never executes the analyzed code, and nothing is uploaded. There's no telemetry and no AI service.
• Evidence: every relationship links to the exact source line behind it and is labelled verified, inferred, or unresolved. When static analysis can't prove something, it says so.

It's MIT licensed and still early: JavaScript and TypeScript only, and Windows support isn't verified yet. If you onboard engineers onto large codebases or review risky changes, I'd value your feedback.

https://github.com/ParsaBazrpash/insiderepo
```

---

## X

**Post 1** (attach the animated walkthrough):

```text
I built InsideRepo: point it at a JS/TS repo and get a local, interactive architecture map: modules, call paths, API routes, cycles, and change impact.

It never runs your code, nothing is uploaded, and every edge links to the source line that proves it.

npx insiderepo@next .
github.com/ParsaBazrpash/insiderepo
```

**Post 2** (reply, attach `change-impact.png`):

```text
Change impact shows direct and transitive dependents with the import path between them, plus related tests.

Real example from the reproducible demos: in Express 5.1.0, lib/utils.js has 7 direct and 115 transitive static dependents.
```

**Post 3** (reply):

```text
Honest limits: JS/TS only, static analysis (no runtime tracing), conservative call resolution, Windows not verified yet. It's a release candidate, and reports of wrong edges are the most useful feedback.
```

---

## Product Hunt

Launch only after the npm release and a few days of feedback from the posts above.

- **Name:** InsideRepo
- **Tagline** (60 characters maximum): `Local, evidence-backed architecture maps for JS/TS repos`
- **Topics:** Developer Tools, Open Source, GitHub
- **Gallery:** the animated walkthrough first, then change impact, call paths, cycles, and onboarding screenshots, all real captures from `docs/media`.

**Description:**

```text
InsideRepo turns a JavaScript or TypeScript repository into an interactive architecture map, on your machine. Explore modules and API routes, see what a change can affect (with the tests that cover it), follow static call paths, find circular dependencies, and compare two Git revisions. It never runs your code, there's no telemetry, and every relationship links to the source line behind it. Free and MIT licensed.
```

**Maker comment:**

```text
I built InsideRepo to shorten the "where does anything live?" phase of joining a codebase. It's deliberately static and local: it parses code with the TypeScript Compiler API and never executes or uploads anything. Each relationship is labelled verified, inferred, or unresolved so you know how much to trust it. It's a release candidate, so it supports JS/TS only and Windows isn't verified. Feedback on wrong edges helps most.
```

---

## Dev.to

**Title:** `Mapping a JavaScript codebase without running it: how InsideRepo builds evidence-backed architecture graphs`

**Tags:** `javascript`, `typescript`, `opensource`, `devtools`

**Outline:**

1. **The problem.** Reading an unfamiliar repository file by file, and why "what breaks if I change this?" is hard to answer.
2. **Ground rules.** Never execute analyzed code; every edge has evidence and a confidence. Why "unresolved" beats a confident guess.
3. **How it works.** A bounded scanner, then parsing with the TypeScript Compiler API (no program or type checker), then module resolution (relative paths, `tsconfig` paths, workspaces), then a versioned graph with stable IDs. Include the Mermaid architecture diagram from the README.
4. **Walkthrough on the storefront demo.** Change impact of `src/lib/money.ts` (6 direct, 7 transitive, 2 related tests); call paths from `POST /api/checkout` (9 paths); the cart → pricing → promotions cycle. Use the screenshots and the commands from `docs/getting-started.md`.
5. **A real project.** Express 5.1.0: 142 modules, 377 verified imports, 296 verified calls, `lib/utils.js` with 7 direct and 115 transitive dependents, and no cycles. The 601 unresolved calls are all `express()` calls through the `index.js` re-export, which shows why "unresolved" is reported instead of guessed.
6. **Performance lessons.** Switching ELK node placement from `NETWORK_SIMPLEX` to `BRANDES_KOEPF` took a 260-node layout from 145 s to 1.5 s, with the measurements from `docs/PERFORMANCE.md`.
7. **Security lessons.** Why revision comparison avoids `git archive` (smudge filters are code execution), and DNS-rebinding protection for a localhost server.
8. **Limitations and how to contribute.** Link to good first issues.

Every claim in the article should link to the demo page, the performance page, or the source.
