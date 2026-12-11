# Product specification

## Vision

InsideRepo makes understanding an unfamiliar codebase feel like navigating a map: begin with the system, zoom into packages and modules, follow evidence-backed relationships, and arrive at source without losing context.

## Target users

1. Developers onboarding to an existing repository.
2. Maintainers reviewing architecture drift and dependency risk.
3. Contributors estimating the impact of a change before editing.
4. Technical leads explaining a system without maintaining diagrams by hand.

## Core jobs

- “Show me how this repository is organized.”
- “Where is this feature implemented and what does it depend on?”
- “What could break if I change this symbol or module?”
- “Where are dependency cycles and architectural boundaries being crossed?”
- “Give me an exportable, evidence-backed view I can share.”

## First-release scope

### Inputs

- A local Git working tree selected by the user.
- A public GitHub repository downloaded into bounded temporary storage after explicit user action.
- JavaScript and TypeScript source, `package.json`, supported TypeScript configuration, and Git metadata.

### Analysis

- File inventory with explicit ignore rules and safe size limits.
- Language, package-manager, workspace, and supported framework detection.
- TypeScript Compiler API parsing without evaluating project code.
- Files, modules, exported functions, classes, interfaces, type aliases, and supported HTTP route conventions.
- Static imports/exports and resolvable local module dependencies.
- Dependency cycles, direct/reverse dependencies, and bounded change-impact traversal.
- Supported, statically resolvable call paths. Dynamic calls remain unknown rather than guessed.
- A source location and confidence (`verified`, `inferred`, or `unresolved`) for every relationship.

### Experience

- Overview, package, module, file, dependency, cycle, and impact views.
- Pan, zoom, fit, minimap, automatic layout, expand/collapse, search, and filters.
- Node/edge inspection with source evidence and navigation.
- Mermaid, SVG, PNG, and JSON export of the current filtered view, with explicit fidelity limitations.
- CLI command that starts the local application and opens a selected repository.

## Not in the first release

- Executing repository code, language servers, build scripts, or package-manager lifecycle scripts.
- Private GitHub authentication, collaboration accounts, cloud storage, or mandatory telemetry.
- Complete runtime call graphs, runtime data flow, security vulnerability claims, or non-JS/TS semantic analysis.
- AI-generated explanations. A future optional provider boundary may consume the deterministic graph, but core functionality cannot depend on it.

## Functional requirements

| ID  | Requirement                       | Acceptance signal                                                                     |
| --- | --------------------------------- | ------------------------------------------------------------------------------------- |
| F1  | Analyze a local repository safely | A supported fixture produces a deterministic inventory without executing fixture code |
| F2  | Map module dependencies           | Resolved edges include importer/importee source locations                             |
| F3  | Explore graph interactively       | Users can search, filter, select, pan, zoom, and inspect evidence                     |
| F4  | Detect cycles                     | Known fixture cycles are reported once in stable order                                |
| F5  | Estimate impact                   | Reverse traversal returns bounded dependents and explains path evidence               |
| F6  | Navigate to source                | Node/symbol selection resolves to file, line, and column                              |
| F7  | Export                            | JSON is lossless; visual exports match the current filtered view                      |
| F8  | Launch locally                    | One documented CLI command starts the UI without accounts or API keys                 |

## Non-functional requirements

- No repository content leaves the machine by default.
- Analysis output must be deterministic for identical inputs and tool versions.
- A 10,000-file supported repository should reach an initial map within 30 seconds on a contemporary laptop; progress and cancellation are required.
- Corrupt, huge, binary, symlinked, and adversarial inputs must fail safely with actionable messages.
- The main map and inspection workflow must be keyboard accessible and usable at 1280×720.

## Success measures

- Median time from install to first useful map under five minutes.
- At least 90% of resolved dependency edges in the conformance fixtures carry exact source evidence.
- No source-code network requests in the default workflow.
- Healthy community signals: successful installs, repeat use, issue resolution time, contributors, and stars—without invasive analytics.
