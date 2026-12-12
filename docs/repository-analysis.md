# Repository analysis

This guide explains what happens when InsideRepo analyzes a repository, what ends up in the graph, and how to read the result. The precise extraction rules are in the [static analysis reference](STATIC_ANALYSIS.md).

## Choosing a repository

| Source                     | How                                                                       | Notes                                                                                        |
| -------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Local directory            | `insiderepo /path/to/repo`, or enter the path on the landing page         | The path must be a readable directory. Nothing is copied.                                    |
| Public GitHub repository   | `insiderepo https://github.com/owner/repo --ref v1.2.3`, or paste the URL | A bounded snapshot is downloaded to a temporary directory and deleted afterward.             |
| Two revisions of local Git | **Compare** mode in the workspace (base and head revision)                | Trees are read from Git object storage. Nothing is checked out, and no hooks or filters run. |

The landing page also offers a built-in demo fixture, so you can try the workspace without choosing a repository.

## What the analyzer does

1. **Scan.** The scanner walks the repository with bounded, symlink-safe reads. It honours `.gitignore` files and skips dependency folders, build output, coverage, caches, minified bundles, source maps, binaries, environment files, credentials, and private keys. Add your own exclusions with `--exclude` (repeatable).
2. **Detect.** It reads `package.json` manifests, `pnpm-workspace.yaml`, and `tsconfig*.json` as data to find the package manager, workspace packages, frameworks, entry points, and path aliases.
3. **Parse.** Each JavaScript or TypeScript file is parsed with the TypeScript Compiler API into a syntax tree. No program or language service is created, and no module is loaded.
4. **Resolve.** Import specifiers are resolved to repository files, workspace packages, or external packages. Specifiers that cannot be resolved become unresolved-reference nodes instead of guesses.
5. **Build the graph.** Declarations, relationships, framework routes, diagnostics, and statistics are written to a versioned knowledge graph with stable IDs.

Default limits are 1.5 MB per file, 250 MB of accepted source, 50,000 files, and 50,000 directories. Analysis can be cancelled at any point between files: press <kbd>Ctrl</kbd>+<kbd>C</kbd> in the CLI or close the browser tab.

## What is in the graph

| Node kinds                                     | Edge kinds                                                          |
| ---------------------------------------------- | ------------------------------------------------------------------- |
| repository, directory, file, module            | `contains`, `declares`, `entry-point`                               |
| function, class, interface, type alias, method | `imports`, `dynamic-imports`, `re-exports`, `exports`, `depends-on` |
| API endpoint                                   | `calls`, `extends`                                                  |
| external package, unresolved reference         | `handles-route`                                                     |

Every edge has a **confidence** and a **provenance**, and most carry one or more exact source references (`file:line:column`):

- **Verified.** Direct syntax or deterministic module resolution, such as `import { x } from "./y"` resolving to `y.ts`.
- **Inferred.** A documented framework convention, such as `app/api/cart/route.ts` exporting `POST` being treated as the `POST /api/cart` endpoint.
- **Unresolved.** The syntax exists, but its target cannot be established, such as an import of a file that does not exist or a call to a name that is ambiguous.

The workspace draws the three confidence levels differently. Verified edges are solid slate lines, inferred edges are dashed amber lines, and unresolved edges are dashed red lines that lead to an unresolved-reference node. The canvas legend repeats this, and the inspector names the confidence in text, so colour is never the only signal. Confidence filters are in **Graph settings**.

## Diagnostics

Diagnostics explain what the analyzer could not do. They are shown in the workspace inspector and are included in the graph JSON.

| Code                                                                                             | Meaning                                                                                 |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `module-unresolved`                                                                              | A relative, alias, or workspace import did not resolve to a file.                       |
| `dynamic-import-nonliteral`                                                                      | `import()` with a computed specifier. It is not followed.                               |
| `call-unresolved`                                                                                | A callee is imported from a module that does not export it, or the name is ambiguous.   |
| `call-unsupported`                                                                               | A call shape that static analysis does not resolve, such as property or external calls. |
| `call-diagnostics-truncated`                                                                     | A file reached the limit of 40 call diagnostics; further ones were dropped.             |
| `inheritance-unresolved`                                                                         | A class `extends` a name that does not resolve to a declaration.                        |
| `route-handler-unresolved`                                                                       | An Express route's named handler does not resolve to a declaration.                     |
| `syntax-error`                                                                                   | The file has syntax errors. Facts from the parts that did parse are kept.               |
| `source-too-complex`                                                                             | The file is nested deeply enough to exhaust the parser's stack. It is skipped.          |
| `file-size-limit`, `file-count-limit`, `repository-size-limit`, `directory-count-limit`          | A scanner limit was reached.                                                            |
| `symbolic-link-skipped`, `symbolic-link-outside-root`, `binary-file-skipped`, `not-regular-file` | A file was skipped for safety.                                                          |
| `manifest-invalid`, `tsconfig-invalid`, `workspace-config-unreadable`                            | A configuration file could not be parsed. Analysis continues without it.                |

## Reading the statistics

`--stats` prints a summary like this one for the [storefront demo](../examples/storefront):

```text
Analysis statistics
  Files discovered: 21
  Files analyzed:   18
  Files skipped:    0
  Source bytes:     7,474
  Lines:            267
  Graph symbols:    36
  Dependencies:     33
  Unresolved refs:  2
```

"Files discovered" counts every file the scanner accepted. "Files analyzed" counts the JavaScript and TypeScript files that were parsed; the difference is manifests, documentation, and configuration that are inventoried but not parsed. "Files skipped" counts files rejected by a limit or safety rule. "Unresolved refs" counts the unresolved-reference nodes, which are listed in the inspector and the graph JSON.

## Exporting the graph

`insiderepo analyze . > graph.json` writes the full graph to stdout, and `insiderepo export . -o graph.json` writes it to a file. The top-level keys are `schemaVersion`, `analysisVersion`, `generatedAt`, `repository`, `statistics`, `nodes`, `edges`, and `diagnostics`. The schema version (`1.0.0`) changes only when the contract changes. The analysis version changes when the same input can produce different facts.

Inside the workspace, **Export diagram** saves the _current filtered view_ as Mermaid, SVG, PNG, or JSON.

## Making results more accurate

- **Exclude generated code** with `--exclude "generated/"` so it does not dominate hub-module rankings.
- **Keep `tsconfig.json` `paths` in the repository root or package roots.** `extends` chains are not followed, so aliases declared only in a base config are not seen.
- **Prefer named imports over namespace property calls** if you want call paths. `import { save } from "./db"; save()` resolves, while `db.save()` is reported as unsupported.
- **Check the unresolved count.** A large number usually points to an alias configuration that is not visible to the analyzer, or to a CommonJS re-export chain. See [Troubleshooting](troubleshooting.md).
