# Getting started

This walkthrough takes about ten minutes. It uses `examples/storefront`, a small original repository that ships with InsideRepo and exercises every feature. Nothing in it is installed or run.

## 1. Install and build

You need Node.js 22 or newer and pnpm 11. See [Installation](installation.md) for other options.

```bash
git clone https://github.com/ParsaBazrpash/insiderepo.git
cd insiderepo
pnpm install
pnpm build
```

`pnpm build` produces the production web application and the self-contained CLI in `packages/cli/dist`.

## 2. Open the demo repository

```bash
node packages/cli/dist/index.js examples/storefront
```

The terminal shows progress while the repository is scanned, parsed, and resolved. Then the workspace opens at `http://127.0.0.1:3000` (or the next free port). If no browser opens, copy the printed URL. Press <kbd>Ctrl</kbd>+<kbd>C</kbd> in the terminal when you are done.

You can also run `pnpm dev`, open `http://127.0.0.1:3000`, and paste the absolute path of `examples/storefront` into the landing page.

## 3. Explore the architecture

The workspace opens in **Architecture** mode: the repository, its top-level directories, and the relationships between them.

- Press <kbd>Space</kbd> on a focused directory, or double-click it, to expand it one level.
- Click a module to open it in the inspector on the right. The inspector shows its source, symbols, dependencies, dependents, potential impact, and static call paths.
- Use the **mode menu** in the toolbar, or number keys <kbd>1</kbd>–<kbd>7</kbd>, to switch views.

![Architecture view](media/architecture.png)

## 4. Ask "what does this change touch?"

1. Press <kbd>⌘</kbd>/<kbd>Ctrl</kbd>+<kbd>K</kbd> and search for `money.ts`. Press <kbd>Enter</kbd> to select it.
2. In the inspector, choose **Highlight impact**.

The graph switches to **Change impact**. `src/lib/money.ts` has 6 direct and 7 transitive dependents, including all three API route files, which reach it through the services layer. The inspector lists each dependent with the import path that connects it, and the two test files that cover it. Raise or lower **Traversal depth** to widen or narrow the search.

## 5. Follow a request through the code

Search for `placeOrder` and choose **Open call paths**. The graph shows statically discoverable calls: `placeOrder` → `reserveStock` → `getProduct` → `findProduct` → `query`, and more. The inspector lists each path and two kinds of gaps, which are shown rather than guessed:

- **Unresolved** — `track` is imported from `@/lib/tracking`, which does not exist.
- **Unsupported** — calls such as `console.info(...)` and `pool.query(...)` are property calls the analyzer does not expand.

## 6. Find the circular dependency

Switch to **Cycles**. `cart.ts`, `pricing.ts`, and `promotions.ts` import each other. Nodes in a cycle carry a marker on every view, and impact analysis stops at cycles instead of looping.

## 7. Read the onboarding guide

Switch to **Onboarding** for a deterministic reading order, entry points, configuration files, API routes, data access (`pg` in `src/db/client.ts`), and tests. Every item links back to the graph. No AI service is used.

## 8. Export what you found

**Export** writes the current filtered view as Mermaid, SVG, PNG, or JSON. For the whole graph, use the CLI:

```bash
node packages/cli/dist/index.js analyze examples/storefront --stats > storefront.json
```

## Next steps

- Point InsideRepo at your own repository: `node packages/cli/dist/index.js /path/to/repo`.
- Try a public repository: `node packages/cli/dist/index.js https://github.com/expressjs/express --ref v5.1.0`.
- Read [Graph navigation](graph-navigation.md) for every mode and shortcut, and [Repository analysis](repository-analysis.md) for what the analyzer can and cannot see.
