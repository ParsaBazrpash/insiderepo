# InsideRepo organic-growth plan

Status: prepared on 2026-12-13. Goals are not actual results. Nothing here authorizes posting, outreach, spending, analytics installation, or publishing.

## North star and milestone ladder

The near-term goal is **100 genuine GitHub stars from developers who independently choose to follow the project**. Stars are a discovery signal, not the product outcome. Accuracy reports, repeat usage, contributors, and useful conversations are stronger evidence that InsideRepo solves a real problem.

| Milestone   | What must be true beyond the star count                                                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 100 stars   | At least 10 substantive feedback items, 3 external issue authors, and a documented view of the two strongest acquisition channels.                                       |
| 500 stars   | At least 10 external contributors or repeat issue authors, a stable release, recurring technical content, and support load that the maintainer can sustain.              |
| 1,000 stars | A visible contributor pipeline, maintainership expectations, release cadence, governance/security response capacity, and evidence of repeat usage beyond launch traffic. |

No milestone may be pursued through bought stars, engagement pods, vote exchanges, giveaways tied to engagement, fake accounts, indiscriminate DMs, or repetitive community posting.

## Actual baseline versus goals

Snapshot time: 2026-12-13, approximately 13:05 America/Chicago.

| Metric                      |                                            Actual baseline |                    30-day goal | 30-day planning range, not a forecast | Source and caveat                                                                                                |
| --------------------------- | ---------------------------------------------------------: | -----------------------------: | ------------------------------------: | ---------------------------------------------------------------------------------------------------------------- |
| GitHub stars                |                                                          0 |                            100 |                                40–150 | Public GitHub repository API.                                                                                    |
| Forks                       |                                                          0 |                             10 |                                  3–20 | Public GitHub repository API.                                                                                    |
| Repository visitors         |                                                Unavailable |                   1,500 unique |                             500–3,000 | Requires authenticated GitHub traffic API; 14-day history expires, so snapshot weekly.                           |
| Repository clones           |                                                Unavailable |             200 unique cloners |                                50–400 | Requires authenticated GitHub traffic API; cloning is not the same as usage.                                     |
| npm downloads               | Not applicable: package unpublished; endpoint returned 404 | 500 weekly downloads by day 30 |                             100–1,000 | npm counts CI/cache traffic and is not a unique-user metric. Start after publication.                            |
| Website visitors            |                                                Unavailable |          2,000 unique visitors |                             600–4,000 | Homepage returns HTTP 200, but no approved analytics source is connected. Do not add telemetry without approval. |
| Open issues                 |                                                          0 |          10 substantive issues |                                  5–20 | GitHub count includes pull requests in some API fields; label feedback separately.                               |
| External contributors       |                           0 (1 contributor total: founder) |                              3 |                                   1–6 | Public contributor API; count humans other than the founder.                                                     |
| User-feedback conversations |                                                 0 recorded |                             20 |                                  8–35 | Manually log substantive threads, issues, or calls; do not count likes.                                          |

Planning ranges are sensitivity bands for resourcing, not promises. The first weekly review should replace them with observed conversion rates.

## Measurement system

Do not add product telemetry. Use aggregate platform data and manual feedback records.

### Weekly snapshot

Capture every Monday and on each launch day:

```bash
gh api repos/ParsaBazrpash/insiderepo \
  --jq '{captured_at: now|todate, stars: .stargazers_count, forks: .forks_count, open_issues: .open_issues_count, subscribers: .subscribers_count}'

gh api repos/ParsaBazrpash/insiderepo/traffic/views
gh api repos/ParsaBazrpash/insiderepo/traffic/clones
gh api repos/ParsaBazrpash/insiderepo/traffic/popular/referrers
gh api repos/ParsaBazrpash/insiderepo/traffic/popular/paths

npm view insiderepo@next version
curl --fail --show-error --silent \
  https://api.npmjs.org/downloads/point/last-week/insiderepo
```

GitHub traffic endpoints require push access and retain only a short window. Store only aggregate counts in a private or maintainer-approved sheet; never commit visitor-identifying data or tokens.

### Tracking table

Append one row per snapshot. Keep unavailable fields blank rather than writing zero.

| Date       | Stars | Forks | Unique repo visitors | Unique cloners | npm weekly downloads | Website unique visitors | Open feedback issues | External contributors | Feedback conversations | Primary activity                        |
| ---------- | ----: | ----: | -------------------: | -------------: | -------------------: | ----------------------: | -------------------: | --------------------: | ---------------------: | --------------------------------------- |
| 2026-12-13 |     0 |     0 |                    — |              — |                    — |                       — |                    0 |                     0 |                      0 | Pre-launch baseline; no public campaign |

### Attribution

Use distinct, human-readable UTM links only where the platform permits them, for example `?utm_source=linkedin&utm_medium=social&utm_campaign=rc1`. GitHub itself may strip or aggregate referral detail. Do not use redirect cloaking.

For each post record: approval, publish time, URL, asset, impressions if available, clicks, GitHub referral traffic, stars during the next 24/72 hours, installs/downloads, issues, and qualitative feedback. Correlation is not attribution; label it as an observed window.

### Quality metrics

Review these before celebrating reach:

- percentage of new issues containing a reproducible example;
- time to first maintainer response;
- number of accuracy bugs turned into fixtures;
- external pull requests merged;
- repeat commenters/issue authors;
- ratio of substantive feedback conversations to total launch posts;
- support hours required per new active contributor.

## Thirty-day calendar

Day 1 begins only after the npm package, release notes, install verification, and cross-platform release gates are approved. If a prerequisite slips, move the calendar; do not post an install command that fails.

| Day | Action                                                                                                 | Asset/output                             | Measurable objective                                                          |
| --: | ------------------------------------------------------------------------------------------------------ | ---------------------------------------- | ----------------------------------------------------------------------------- |
|   1 | Publish approved npm/GitHub release; apply description, topics, and social preview.                    | Release notes, `social-preview.png`.     | Clean install verified twice; baseline snapshot.                              |
|   2 | Founder LinkedIn post and X launch thread, spaced rather than simultaneous.                            | Short demo and change-impact screenshot. | 10 substantive replies/click-through sessions combined; no star solicitation. |
|   3 | Answer every technical response; turn reproducible reports into labelled issues.                       | Issue forms.                             | Median first response under 12 hours.                                         |
|   4 | Publish the first problem-led article on static change impact.                                         | Content concept 1.                       | 3 useful comments or counterexamples.                                         |
|   5 | Submit a Peerlist project/update after profile review.                                                 | Square preview.                          | 2 feedback conversations.                                                     |
|   6 | Maintenance day: fix docs/install friction discovered during launch.                                   | Changelog and issues.                    | Close or triage every launch blocker.                                         |
|   7 | Weekly metrics review; choose the best channel by qualified feedback, not raw impressions.             | Snapshot table.                          | Actual week-one conversion baseline.                                          |
|   8 | Prepare one subreddit-specific post; ask moderators first if rules are ambiguous.                      | Reddit draft rewritten for community.    | Permission or a documented skip decision.                                     |
|   9 | If allowed, publish to one subreddit and remain available.                                             | Real screenshot plus technical body.     | 5 substantive comments; zero removals/warnings.                               |
|  10 | Publish the Express architecture breakdown as a technical note.                                        | Pinned report.                           | 2 accuracy discussions.                                                       |
|  11 | Contributor welcome pass: refine one good-first issue based on questions received.                     | Scoped issue.                            | One external expression of interest.                                          |
|  12 | Publish the localhost/DNS-rebinding security article.                                                  | Content concept 4.                       | 2 security-review comments.                                                   |
|  13 | No promotion. Help users, review contributions, and improve troubleshooting.                           | Docs changes.                            | All open questions answered.                                                  |
|  14 | Weekly review and 100-star pacing check. Continue what produces qualified traffic; stop weak channels. | Metrics snapshot.                        | Decision log with one continue/stop experiment.                               |
|  15 | Founder evaluates HN readiness and community history. If appropriate, writes Show HN personally.       | Founder-authored submission only.        | Rule checklist complete; no generated prose.                                  |
|  16 | If posted, dedicate the day to HN discussion; otherwise publish the Git object-safety article.         | Content concept 5.                       | Thoughtful answers to every good-faith question.                              |
|  17 | Package one 60-second deeper demo from the five-repository report.                                     | Zod cycle or Axios hub walkthrough.      | 3 saves/bookmarks or technical replies.                                       |
|  18 | Publish to DEV only if the article stands alone educationally.                                         | Original technical article.              | Read completion/comments where available; no backlink-only post.              |
|  19 | Dependency-hub comparison across the five pinned repositories.                                         | Generated tables.                        | One maintainer/developer correction or insight.                               |
|  20 | Maintenance and contributor day.                                                                       | Issues/PRs.                              | First-response SLA maintained.                                                |
|  21 | Weekly metrics and cohort review.                                                                      | Snapshot.                                | Identify stars-to-feedback and visitor-to-install ratios where data exists.   |
|  22 | Prepare DevHunt free listing; do not pay or submit without approval.                                   | Listing copy/gallery.                    | Submission-ready checklist.                                                   |
|  23 | Publish architecture-diff article/demo.                                                                | Revision comparison screenshot.          | 2 concrete use cases from readers.                                            |
|  24 | Share one concise X follow-up based on a real fix or user question, not a repeated launch post.        | Before/after evidence.                   | Qualified discussion, not impressions alone.                                  |
|  25 | Product Hunt readiness review. Delay if install, website, support, or gallery is weak.                 | PH checklist.                            | Go/no-go decision with reasons.                                               |
|  26 | If approved, schedule Product Hunt; otherwise invest in docs and community issues.                     | Approved listing only.                   | No upvote request language.                                                   |
|  27 | Publish layout-performance engineering story.                                                          | Benchmark charts/numbers.                | Reproduction or benchmark comparison.                                         |
|  28 | Weekly metrics review; assess 100-star goal honestly.                                                  | Snapshot.                                | Actual vs goal variance and next experiment.                                  |
|  29 | Write a transparent month-one retrospective: what developers used, what failed, what changed.          | Actual metrics and lessons.              | At least 3 actionable responses.                                              |
|  30 | Decide next milestone plan: continue toward 100, consolidate at 100, or begin 500 plan.                | Decision memo.                           | Roadmap tied to observed demand and support capacity.                         |

## Experiments and stop rules

Run one variable at a time where practical: problem framing, asset, or channel—not all three. A channel is worth continuing when it creates qualified repository visits, installs, accuracy reports, or contributor conversations.

Pause a channel when any of these occurs:

- a moderator warns or removes a post;
- the same community has already seen substantially similar material;
- support backlog exceeds two business days;
- installation or release verification is failing;
- the post creates impressions but no qualified visits or feedback across two attempts;
- community members perceive the activity as repetitive promotion.

## From 100 to 500

1. Convert the strongest launch questions into a monthly technical series.
2. Turn every valid analysis miss into a public fixture and changelog entry.
3. Build contributor paths around framework fixtures, Windows verification, caching, and layout work.
4. Publish release-specific breakdowns, not generic launch reposts.
5. Add a lightweight governance/maintainer guide before contribution volume requires it.
6. Review whether the public website should remain a marketing surface only; never weaken local repository protections for growth.

Target condition for 500: three consecutive months with external contributions or substantive accuracy reports, not merely a single viral traffic spike.

## From 500 to 1,000

1. Establish a predictable release and security-response cadence.
2. Recruit and document reviewer/triager roles based on demonstrated contribution.
3. Maintain a public analyzer-accuracy corpus with licenses and pinned revisions.
4. Create comparison content from real releases and user-permitted case studies.
5. Consider discussions/community calls only if moderation capacity exists.
6. Keep the roadmap evidence-led; do not announce language support before a real analyzer and fixtures exist.

Target condition for 1,000: growth is accompanied by recurring contributors, manageable support load, and repeat usage signals. If those are absent, optimize product truth and retention before reach.

## Weekly review template

```text
Period:
Actual metrics captured:
Unavailable metrics and why:
Activities shipped:
Qualified feedback received:
Accuracy bugs converted to fixtures:
External contributions:
Best channel by qualified outcome:
Weakest channel and stop/iterate decision:
Support load:
Next experiment:
Claims or docs that need correction:
```
