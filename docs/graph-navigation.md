# Graph navigation

The workspace has three panes. On the left is the repository sidebar (search and file tree), in the middle the architecture map, and on the right the inspector for the selected node or relationship. Both side panels can be resized with the mouse or, when their handle is focused, with the arrow keys, and toggled from the toolbar. On small screens they open as overlays.

![The workspace with the repository sidebar, the architecture map, and the inspector.](media/architecture.png)

## Modes

The **Graph mode** selector switches between projections of the same graph. A mode appears only when the graph has evidence for it. For example, **API routes** is hidden when no endpoint was detected.

| Key | Mode          | What it shows                                                                                           |
| --- | ------------- | ------------------------------------------------------------------------------------------------------- |
| 1   | Architecture  | The repository and directory hierarchy. Directories expand one level at a time.                         |
| 2   | Files         | The file dependency graph.                                                                              |
| 3   | Modules       | Module imports, dynamic imports, and re-exports, including external packages and unresolved references. |
| 4   | Functions     | Supported static call and inheritance relationships.                                                    |
| 5   | API routes    | Detected endpoints and the functions or modules that handle them.                                       |
| 6   | Cycles        | Modules that take part in circular dependencies.                                                        |
| 7   | Change impact | Potential reverse impact of the selected node. Requires a selection.                                    |
| —   | Call paths    | Static call paths from the selected entry point or function.                                            |
| —   | Onboarding    | A deterministic reading guide built from the graph.                                                     |
| —   | Compare       | Architecture differences between two Git revisions of a local repository.                               |

Number keys work whenever focus is not in a text field.

## Selecting and expanding

- **Click** a node, or focus it with <kbd>Tab</kbd> and press <kbd>Enter</kbd>, to select it. The inspector shows its path, kind, source preview, declared symbols, incoming and outgoing relationships, and actions.
- **Expand a directory** in Architecture mode by double-clicking it or pressing <kbd>Space</kbd> while it is focused.
- **Click an edge** to inspect the relationship: its kind, confidence, provenance, and every source location that proves it. The first location is shown in a source preview with that line highlighted, and both endpoints link back to the map.
- **Search** with <kbd>⌘</kbd>/<kbd>Ctrl</kbd>+<kbd>K</kbd>. Filter by kind, move with <kbd>↑</kbd>/<kbd>↓</kbd>, and press <kbd>Enter</kbd> to select and focus the result. <kbd>Esc</kbd> clears the query and closes open popovers.
- **Fit and zoom** with the canvas controls in the lower-left corner, or toggle full-screen from the canvas toolbar. The map refits automatically when the mode or the expanded directories change.

## Change impact

Select a file, module, or symbol, then choose **Highlight impact** in the inspector or press <kbd>7</kbd>. The map shows the selection, its direct dependents, and transitive dependents up to the configured depth (default 6, range 1 to 12). The inspector lists:

- direct and transitive dependents, each with the shortest evidence path back to the selection;
- related tests, either from imports and calls out of test files (verified or inferred) or from the `*.test`, `*.spec`, and `__tests__` naming convention (inferred);
- cycles encountered, which are reported once instead of being traversed repeatedly.

Impact is a statement about static dependencies: "these modules import, directly or transitively, the thing you are changing". It is not a guarantee about runtime behaviour.

![Change impact of src/lib/money.ts in the storefront demo.](media/change-impact.png)

## Call paths

Select a function, method, or API endpoint and choose **Open call paths**. InsideRepo walks resolved `calls` edges and shows up to 25 simple paths, each with its confidence and source locations, up to the configured depth (default 6). Unsupported and unresolved calls along the way are listed beside the paths instead of being expanded. This is a static view of _possible_ paths, not a runtime trace.

![Static call paths from placeOrder in the storefront demo.](media/call-paths.png)

## Cycles

Cycles mode shows strongly connected groups of modules and the imports between them. Modules in a cycle also carry a cycle marker in every other mode, and change-impact results say how many cycles a traversal crosses. Click an import edge inside the cycle to see the source line that creates it.

![The storefront cycle between cart.ts, pricing.ts, and promotions.ts.](media/circular-dependencies.png)

## Onboarding

The onboarding guide summarizes facts from the graph: an overview, entry points, high-connectivity modules, configuration files, API endpoints, modules that import a known database or ORM package, test files, and a suggested reading order. Each item links back to the map. When the graph has no evidence for a section, the guide says so instead of filling it in. No AI service is used.

## Compare

For local Git repositories, enter a base and a head revision, such as `main` and `HEAD`, or `HEAD~1` and `HEAD`. InsideRepo reads both trees from Git object storage, analyzes them, and lists added and removed files and symbols, changed dependency targets, added and removed relationships, and dependency cycles introduced by the head revision. Remote URLs are not accepted in this mode.

## Graph settings and large graphs

**Graph settings** (the sliders icon) controls:

- **Detail level:** Focused (70 nodes), Balanced (140 nodes, the default), or Detailed (260 nodes).
- **Confidence:** show or hide verified, inferred, and unresolved relationships.
- **External packages** and **Unresolved references** visibility.
- **Impact depth** and **Call path depth** (1 to 12).

When a mode has more candidates than the detail level allows, the selection is kept and the remaining nodes are ranked by the number of visible relationships. The canvas then shows "Showing N of M", so you know the view is partial. Searching narrows the projection to matching nodes and their neighbours, which is the fastest way to work in a large repository.

## Exports

**Export diagram** saves the current filtered projection as Mermaid, SVG, PNG, or JSON. Exports follow the active mode, selection, and filters, so what you download matches what you see. For the complete graph, use `insiderepo export`.
