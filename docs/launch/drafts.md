# Launch drafts

> [!IMPORTANT]
> **Drafts only. Nothing here has been posted.** Each post needs the product owner's approval before publishing. Post only after `0.1.0-rc.1` is on npm, or change the install line to the source instructions. Post from a personal account that clearly identifies the author as the maintainer. Do not ask for upvotes, stars, or coordinated engagement, and do not post the same text to many communities at once.

Every number below comes from [`docs/demos`](../demos/README.md) and [`docs/PERFORMANCE.md`](../PERFORMANCE.md). If the numbers change, update them here before posting.

Assets:

- Animated walkthrough: `https://raw.githubusercontent.com/ParsaBazrpash/insiderepo/main/docs/media/insiderepo-demo.png`
- Screenshots: `docs/media/change-impact.png`, `call-paths.png`, `circular-dependencies.png`, `architecture.png`
- Recording: `docs/media/insiderepo-demo.webm` (convert to MP4 for platforms that need it)

---

## Hacker News (Show HN)

**Title** (80 characters maximum):

```text
Show HN: InsideRepo – Local, evidence-backed architecture maps for JS/TS repos
```

**URL:** `https://github.com/ParsaBazrpash/insiderepo`

**First comment:**

```text
Hi HN, I built InsideRepo because getting oriented in an unfamiliar JavaScript or TypeScript codebase still means opening files one by one until a mental model forms.

You point it at a local directory (or a public GitHub URL) and it opens a local workspace with:

- the directory and module structure, with source previews
- change impact: what depends on a file, directly and transitively, with the import path that connects them and the tests that cover them
- static call paths from a route or function
- circular dependencies, API routes (Next.js, Express), and an onboarding reading order
- a diff of the architecture between two Git revisions

Two design choices I care about:

1. It never runs your code. Files are parsed with the TypeScript Compiler API, nothing is installed or built, and revision comparison reads Git objects with ls-tree/cat-file so repository hooks and filters can't run. The server binds to 127.0.0.1, rejects non-loopback Host/Origin headers, and there's no telemetry.

2. Every relationship has evidence and a confidence level: verified (syntax or resolution), inferred (a framework convention), or unresolved. When it can't prove a call target, it says so rather than guessing. That makes call resolution conservative: on Express 5.1.0 it verifies 296 calls and reports 601 as unresolved. All 601 are express() calls in the tests and examples, which go through index.js's `module.exports = require('./lib/express')` re-export, a chain it doesn't follow yet.

Some numbers from an Apple M4: a 10,000-module synthetic repo (442k lines) analyzes in ~3.7 s; the compiled next/dist package (4,334 files, 1.16M lines) in ~10 s. Views are capped at 260 nodes, and layout runs on the main thread.

Limitations: JS/TS only, static analysis only, Windows not verified yet, and this is a release candidate. The repo has a reproducible demo page generated from real output (including Express) and a list of open issues if you'd like to help.

  npx insiderepo@next /path/to/repo

I'd especially like to hear about relationships it gets wrong.
```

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
