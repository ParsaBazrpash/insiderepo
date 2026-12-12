import path from "node:path";
import ts from "typescript";
import type {
  AnalysisDiagnostic,
  GraphEdge,
  GraphEdgeKind,
  GraphNode,
  SourceReference,
} from "@insiderepo/shared";
import { createModuleResolver, type ModuleResolution } from "./module-resolver";
import { sourcePosition, stableId } from "./path-utils";
import { readRepositoryText } from "./safe-read";
import type {
  ParsedRepository,
  RepositoryDetection,
  RepositoryInventory,
  ScanLimits,
  ScanOptions,
} from "./types";

type ImportBinding = { resolution: ModuleResolution; importedName: string };
type PendingCall = {
  caller: string;
  file: string;
  callee: string;
  evidence: SourceReference;
  importBinding?: ImportBinding;
};
type PendingInheritance = {
  source: string;
  file: string;
  targetName: string;
  evidence: SourceReference;
  importBinding?: ImportBinding;
};
type PendingExport = {
  moduleId: string;
  file: string;
  localName: string;
  exportedName: string;
  evidence: SourceReference;
};
type PendingReExport = {
  file: string;
  targetFile: string;
  importedName?: string;
  exportedName?: string;
};
type PendingRouteHandler = {
  moduleId: string;
  endpointId: string;
  file: string;
  handlerName: string;
  evidence: SourceReference;
  importBinding?: ImportBinding;
};
type FileSymbols = {
  declarations: Map<string, string[]>;
  exports: Map<string, string>;
  imports: Map<string, ImportBinding>;
  classMethods: Map<string, Map<string, string>>;
};

const DEFAULT_SOURCE_FILE_BYTES = 1_500_000;

/** Directories of the root or workspace packages that declare `next`. */
function nextApplicationRoots(detection: RepositoryDetection): string[] {
  const workspacePaths = new Set(
    detection.metadata.workspaces.map((workspace) => workspace.path),
  );
  const roots: string[] = [];
  for (const [manifestPath, manifest] of detection.packageManifests) {
    const directory = path.posix.dirname(manifestPath);
    const root = directory === "." ? "" : directory;
    if (root && !workspacePaths.has(root)) continue;
    const dependencies = {
      ...manifest.dependencies,
      ...manifest.devDependencies,
      ...manifest.peerDependencies,
    };
    if ("next" in dependencies) roots.push(root);
  }
  return roots.sort((a, b) => b.length - a.length || a.localeCompare(b));
}

const HTTP_METHODS = new Set([
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
]);

export async function analyzeTypeScriptRepository(
  inventory: RepositoryInventory,
  detection: RepositoryDetection,
  options: Pick<ScanOptions, "signal" | "onProgress"> & {
    limits?: Partial<Pick<ScanLimits, "maxFileBytes">>;
  } = {},
): Promise<ParsedRepository> {
  const nodes = new Map<string, GraphNode>();
  const edges = new Map<string, GraphEdge>();
  const diagnostics: AnalysisDiagnostic[] = [];
  const symbolsByFile = new Map<string, FileSymbols>();
  const pendingCalls: PendingCall[] = [];
  const callDiagnosticsByFile = new Map<string, number>();
  const pendingInheritance: PendingInheritance[] = [];
  const pendingExports: PendingExport[] = [];
  const pendingReExports: PendingReExport[] = [];
  const pendingRouteHandlers: PendingRouteHandler[] = [];
  const nextRouteFiles: { filePath: string; moduleId: string }[] = [];
  const registeredRequires = new WeakSet<ts.CallExpression>();
  const nextAppRoots = nextApplicationRoots(detection);
  const maxFileBytes =
    options.limits?.maxFileBytes ?? DEFAULT_SOURCE_FILE_BYTES;
  const counters = emptyCounters();
  const { resolve, diagnostics: resolverDiagnostics } =
    await createModuleResolver(inventory, detection);
  diagnostics.push(...resolverDiagnostics);

  buildRepositoryHierarchy();
  const sourceFiles = inventory.files.filter((file) => file.language);
  let completed = 0;
  for (const file of sourceFiles) {
    throwIfAborted(options.signal);
    options.onProgress?.({
      phase: "parsing",
      completed,
      total: sourceFiles.length,
      currentPath: file.path,
    });
    let text: string;
    try {
      text = await readRepositoryText(file.absolutePath, maxFileBytes);
    } catch (error) {
      diagnostics.push({
        code: "source-unreadable",
        severity: "warning",
        message: errorMessage(error),
        path: file.path,
      });
      continue;
    }
    try {
      analyzeFile(file.path, file.language ?? "typescript", text);
    } catch (error) {
      // Pathologically nested source can exhaust the parser's call stack.
      // One hostile file must not abort the repository analysis.
      if (!(error instanceof RangeError)) throw error;
      diagnostics.push({
        code: "source-too-complex",
        severity: "warning",
        message:
          "The file is nested too deeply to analyze safely; its symbols and relationships may be incomplete.",
        path: file.path,
      });
    }
    completed += 1;
  }

  options.onProgress?.({
    phase: "resolving",
    completed: 0,
    total:
      pendingCalls.length + pendingInheritance.length + pendingExports.length,
  });
  resolvePendingRelationships();
  for (const route of nextRouteFiles)
    detectNextRoutes(route.filePath, route.moduleId);
  const entryPoints = createEntryPointEdges(detection.metadata.entryPoints);
  counters.moduleDependencies = [...edges.values()].filter(
    (edge) =>
      edge.kind === "imports" ||
      edge.kind === "dynamic-imports" ||
      edge.kind === "re-exports",
  ).length;
  counters.externalDependencies = [...nodes.values()].filter(
    (node) => node.kind === "external-package",
  ).length;
  counters.unresolvedReferences = [...nodes.values()].filter(
    (node) => node.kind === "unresolved-reference",
  ).length;
  return {
    nodes: [...nodes.values()].sort((a, b) => a.id.localeCompare(b.id)),
    edges: [...edges.values()].sort((a, b) => a.id.localeCompare(b.id)),
    diagnostics: diagnostics.sort(compareDiagnostics),
    entryPoints,
    counters,
  };

  function buildRepositoryHierarchy() {
    addNode({
      id: "repository:root",
      kind: "repository",
      name: detection.metadata.name,
      path: ".",
    });
    for (const directory of inventory.directories) {
      if (directory === ".") continue;
      const id = stableId("directory", directory);
      addNode({
        id,
        kind: "directory",
        name: path.posix.basename(directory),
        path: directory,
      });
      const parent = path.posix.dirname(directory);
      addEdge(
        parent === "." ? "repository:root" : stableId("directory", parent),
        id,
        "contains",
        "verified",
        "filesystem",
        [],
      );
    }
    for (const file of inventory.files) {
      const fileId = stableId("file", file.path);
      addNode({
        id: fileId,
        kind: "file",
        name: path.posix.basename(file.path),
        path: file.path,
        ...(file.language ? { language: file.language } : {}),
      });
      const directory = path.posix.dirname(file.path);
      addEdge(
        directory === "."
          ? "repository:root"
          : stableId("directory", directory),
        fileId,
        "contains",
        "verified",
        "filesystem",
        [],
      );
      if (file.language) {
        const moduleId = stableId("module", file.path);
        addNode({
          id: moduleId,
          kind: "module",
          name: path.posix.basename(file.path),
          path: file.path,
          language: file.language,
        });
        addEdge(fileId, moduleId, "declares", "verified", "filesystem", []);
      }
    }
  }

  function analyzeFile(
    filePath: string,
    language: "javascript" | "typescript",
    text: string,
  ) {
    const scriptKind = filePath.endsWith("x")
      ? language === "typescript"
        ? ts.ScriptKind.TSX
        : ts.ScriptKind.JSX
      : language === "typescript"
        ? ts.ScriptKind.TS
        : ts.ScriptKind.JS;
    const sourceFile = ts.createSourceFile(
      filePath,
      text,
      ts.ScriptTarget.Latest,
      true,
      scriptKind,
    );
    counters.lines += countLines(text);
    for (const problem of getParseDiagnostics(sourceFile)) {
      const source = sourcePosition(
        sourceFile,
        filePath,
        problem.start ?? 0,
        (problem.start ?? 0) + (problem.length ?? 0),
      );
      diagnostics.push({
        code: "syntax-error",
        severity: "warning",
        message: ts.flattenDiagnosticMessageText(problem.messageText, " "),
        path: filePath,
        source,
      });
    }

    const moduleId = stableId("module", filePath);
    const fileSymbols: FileSymbols = {
      declarations: new Map(),
      exports: new Map(),
      imports: new Map(),
      classMethods: new Map(),
    };
    symbolsByFile.set(filePath, fileSymbols);
    const expressFactories = new Set<string>();
    const expressRouterFactories = new Set<string>();
    const expressReceivers = new Set<string>();
    let currentCallable = moduleId;
    let currentClass: string | undefined;

    const visit = (node: ts.Node): void => {
      counters.cyclomaticComplexity += complexityIncrement(node);
      if (
        ts.isImportDeclaration(node) &&
        ts.isStringLiteralLike(node.moduleSpecifier)
      ) {
        const resolution = addModuleRelationship(
          moduleId,
          filePath,
          node.moduleSpecifier.text,
          "imports",
          node.moduleSpecifier,
          sourceFile,
        );
        registerImportBindings(
          node.importClause,
          resolution,
          fileSymbols.imports,
        );
        if (node.moduleSpecifier.text === "express" && node.importClause) {
          if (node.importClause.name)
            expressFactories.add(node.importClause.name.text);
          if (
            node.importClause.namedBindings &&
            ts.isNamedImports(node.importClause.namedBindings)
          ) {
            for (const element of node.importClause.namedBindings.elements) {
              if (
                (element.propertyName?.text ?? element.name.text) === "Router"
              )
                expressRouterFactories.add(element.name.text);
            }
          }
        }
      } else if (ts.isExportDeclaration(node)) {
        handleExportDeclaration(node, sourceFile, filePath, moduleId);
      } else if (ts.isVariableStatement(node)) {
        const variableFunctions = handleVariableStatement(
          node,
          sourceFile,
          filePath,
          moduleId,
          fileSymbols,
          expressFactories,
          expressRouterFactories,
          expressReceivers,
        );
        for (const declaration of node.declarationList.declarations) {
          const initializer = declaration.initializer;
          if (!initializer) continue;
          const functionId = variableFunctions.get(declaration);
          if (functionId) {
            const previous = currentCallable;
            currentCallable = functionId;
            ts.forEachChild(initializer, visit);
            currentCallable = previous;
          } else visit(initializer);
        }
        return;
      } else if (ts.isFunctionDeclaration(node)) {
        const name =
          node.name?.text ??
          (hasDefaultModifier(node) ? "default" : "<anonymous>");
        const id = addDeclaration(
          "function",
          name,
          node,
          sourceFile,
          filePath,
          moduleId,
          fileSymbols,
          currentClass,
        );
        counters.functions += 1;
        counters.cyclomaticComplexity += 1;
        registerDirectExport(
          node,
          name,
          id,
          fileSymbols,
          moduleId,
          sourceFile,
          filePath,
        );
        const previous = currentCallable;
        currentCallable = id;
        ts.forEachChild(node, visit);
        currentCallable = previous;
        return;
      } else if (ts.isClassDeclaration(node)) {
        const name =
          node.name?.text ??
          (hasDefaultModifier(node) ? "default" : "<anonymous-class>");
        const id = addDeclaration(
          "class",
          name,
          node,
          sourceFile,
          filePath,
          moduleId,
          fileSymbols,
        );
        counters.classes += 1;
        registerDirectExport(
          node,
          name,
          id,
          fileSymbols,
          moduleId,
          sourceFile,
          filePath,
        );
        for (const clause of node.heritageClauses ?? []) {
          if (clause.token !== ts.SyntaxKind.ExtendsKeyword) continue;
          for (const type of clause.types) {
            const targetName = type.expression.getText(sourceFile);
            pendingInheritance.push({
              source: id,
              file: filePath,
              targetName,
              evidence: sourcePosition(
                sourceFile,
                filePath,
                type.getStart(sourceFile),
                type.getEnd(),
              ),
              importBinding: ts.isIdentifier(type.expression)
                ? fileSymbols.imports.get(type.expression.text)
                : undefined,
            });
          }
        }
        const previousClass = currentClass;
        currentClass = id;
        ts.forEachChild(node, visit);
        currentClass = previousClass;
        return;
      } else if (ts.isInterfaceDeclaration(node)) {
        const id = addDeclaration(
          "interface",
          node.name.text,
          node,
          sourceFile,
          filePath,
          moduleId,
          fileSymbols,
        );
        counters.interfaces += 1;
        registerDirectExport(
          node,
          node.name.text,
          id,
          fileSymbols,
          moduleId,
          sourceFile,
          filePath,
        );
      } else if (ts.isTypeAliasDeclaration(node)) {
        const id = addDeclaration(
          "type",
          node.name.text,
          node,
          sourceFile,
          filePath,
          moduleId,
          fileSymbols,
        );
        counters.typeAliases += 1;
        registerDirectExport(
          node,
          node.name.text,
          id,
          fileSymbols,
          moduleId,
          sourceFile,
          filePath,
        );
      } else if (
        (ts.isMethodDeclaration(node) ||
          ts.isGetAccessorDeclaration(node) ||
          ts.isSetAccessorDeclaration(node) ||
          ts.isConstructorDeclaration(node)) &&
        currentClass
      ) {
        const name = ts.isConstructorDeclaration(node)
          ? "constructor"
          : propertyNameText(node.name, sourceFile);
        if (name) {
          const id = addDeclaration(
            "method",
            name,
            node,
            sourceFile,
            filePath,
            currentClass,
            fileSymbols,
            currentClass,
          );
          counters.methods += 1;
          counters.cyclomaticComplexity += 1;
          const methods =
            fileSymbols.classMethods.get(currentClass) ??
            new Map<string, string>();
          methods.set(name, id);
          fileSymbols.classMethods.set(currentClass, methods);
          const previous = currentCallable;
          currentCallable = id;
          ts.forEachChild(node, visit);
          currentCallable = previous;
          return;
        }
      } else if (
        (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) &&
        !ts.isVariableDeclaration(node.parent)
      ) {
        const position = sourcePosition(
          sourceFile,
          filePath,
          node.getStart(sourceFile),
          node.getEnd(),
        );
        const name =
          ts.isFunctionExpression(node) && node.name
            ? node.name.text
            : `<anonymous@${position.line}:${position.column}>`;
        const id = addDeclaration(
          "function",
          name,
          node,
          sourceFile,
          filePath,
          moduleId,
          fileSymbols,
          currentClass,
        );
        counters.functions += 1;
        counters.cyclomaticComplexity += 1;
        const previous = currentCallable;
        currentCallable = id;
        ts.forEachChild(node, visit);
        currentCallable = previous;
        return;
      } else if (
        ts.isBinaryExpression(node) &&
        node.operatorToken.kind === ts.SyntaxKind.EqualsToken
      ) {
        const exportedName = commonJsExportName(node.left);
        if (exportedName) {
          const evidence = sourcePosition(
            sourceFile,
            filePath,
            node.getStart(sourceFile),
            node.getEnd(),
          );
          if (ts.isIdentifier(node.right))
            pendingExports.push({
              moduleId,
              file: filePath,
              localName: node.right.text,
              exportedName,
              evidence,
            });
          else if (isRequireCall(node.right)) {
            registeredRequires.add(node.right);
            const argument = node.right.arguments[0];
            if (argument && ts.isStringLiteralLike(argument))
              addModuleRelationship(
                moduleId,
                filePath,
                argument.text,
                "re-exports",
                argument,
                sourceFile,
              );
          } else if (
            ts.isArrowFunction(node.right) ||
            ts.isFunctionExpression(node.right)
          ) {
            const id = addDeclaration(
              "function",
              ts.isFunctionExpression(node.right) && node.right.name
                ? node.right.name.text
                : exportedName,
              node.right,
              sourceFile,
              filePath,
              moduleId,
              fileSymbols,
              currentClass,
            );
            counters.functions += 1;
            counters.cyclomaticComplexity += 1;
            fileSymbols.exports.set(exportedName, id);
            addEdge(moduleId, id, "exports", "verified", "syntax", [evidence]);
            const previous = currentCallable;
            currentCallable = id;
            ts.forEachChild(node.right, visit);
            currentCallable = previous;
            return;
          }
        }
      } else if (ts.isCallExpression(node)) {
        if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
          const argument = node.arguments[0];
          if (argument && ts.isStringLiteralLike(argument))
            addModuleRelationship(
              moduleId,
              filePath,
              argument.text,
              "dynamic-imports",
              argument,
              sourceFile,
            );
          else if (argument) {
            const evidence = sourcePosition(
              sourceFile,
              filePath,
              argument.getStart(sourceFile),
              argument.getEnd(),
            );
            const expression = argument.getText(sourceFile);
            const target = stableId(
              "unresolved",
              `${filePath}:dynamic:${expression}`,
            );
            addNode({
              id: target,
              kind: "unresolved-reference",
              name: expression,
              path: filePath,
              source: evidence,
            });
            addEdge(
              moduleId,
              target,
              "dynamic-imports",
              "unresolved",
              "syntax",
              [evidence],
              { specifier: expression },
            );
            diagnostics.push({
              code: "dynamic-import-nonliteral",
              severity: "info",
              message:
                "Dynamic import target is not a string literal and was not resolved.",
              path: filePath,
              source: evidence,
            });
          }
        } else if (isRequireCall(node)) {
          // Declarations and `module.exports =` register their own requires
          // with bindings; any other literal require is still a dependency.
          const argument = node.arguments[0];
          if (
            !registeredRequires.has(node) &&
            argument &&
            ts.isStringLiteralLike(argument)
          ) {
            registeredRequires.add(node);
            addModuleRelationship(
              moduleId,
              filePath,
              argument.text,
              "imports",
              argument,
              sourceFile,
            );
          }
        } else {
          registerCall(
            node,
            sourceFile,
            filePath,
            currentCallable,
            currentClass,
            fileSymbols,
          );
          detectExpressRoute(
            node,
            sourceFile,
            filePath,
            moduleId,
            fileSymbols,
            expressReceivers,
          );
        }
      } else if (ts.isExportAssignment(node)) {
        if (ts.isIdentifier(node.expression))
          pendingExports.push({
            moduleId,
            file: filePath,
            localName: node.expression.text,
            exportedName: "default",
            evidence: sourcePosition(
              sourceFile,
              filePath,
              node.getStart(sourceFile),
              node.getEnd(),
            ),
          });
        else if (
          ts.isArrowFunction(node.expression) ||
          ts.isFunctionExpression(node.expression)
        ) {
          const id = addDeclaration(
            "function",
            "default",
            node.expression,
            sourceFile,
            filePath,
            moduleId,
            fileSymbols,
            currentClass,
          );
          counters.functions += 1;
          counters.cyclomaticComplexity += 1;
          fileSymbols.exports.set("default", id);
          addEdge(moduleId, id, "exports", "verified", "syntax", [
            sourcePosition(
              sourceFile,
              filePath,
              node.getStart(sourceFile),
              node.getEnd(),
            ),
          ]);
          const previous = currentCallable;
          currentCallable = id;
          ts.forEachChild(node.expression, visit);
          currentCallable = previous;
          return;
        }
      }
      ts.forEachChild(node, visit);
    };

    visit(sourceFile);
    if (nextAppRoots.length > 0) nextRouteFiles.push({ filePath, moduleId });
  }

  function handleVariableStatement(
    node: ts.VariableStatement,
    sourceFile: ts.SourceFile,
    filePath: string,
    moduleId: string,
    fileSymbols: FileSymbols,
    expressFactories: Set<string>,
    expressRouterFactories: Set<string>,
    expressReceivers: Set<string>,
  ): Map<ts.VariableDeclaration, string> {
    const functions = new Map<ts.VariableDeclaration, string>();
    for (const declaration of node.declarationList.declarations) {
      const initializer = declaration.initializer;
      if (
        initializer &&
        ts.isPropertyAccessExpression(initializer) &&
        isRequireCall(initializer.expression)
      ) {
        const required = initializer.expression;
        registeredRequires.add(required);
        const argument = required.arguments[0];
        if (argument && ts.isStringLiteralLike(argument)) {
          const resolution = addModuleRelationship(
            moduleId,
            filePath,
            argument.text,
            "imports",
            argument,
            sourceFile,
          );
          if (ts.isIdentifier(declaration.name))
            fileSymbols.imports.set(declaration.name.text, {
              resolution,
              importedName: initializer.name.text,
            });
        }
      }
      if (initializer && isRequireCall(initializer)) {
        registeredRequires.add(initializer);
        const argument = initializer.arguments[0];
        if (argument && ts.isStringLiteralLike(argument)) {
          const resolution = addModuleRelationship(
            moduleId,
            filePath,
            argument.text,
            "imports",
            argument,
            sourceFile,
          );
          if (ts.isIdentifier(declaration.name)) {
            fileSymbols.imports.set(declaration.name.text, {
              resolution,
              importedName: "default",
            });
            if (argument.text === "express")
              expressFactories.add(declaration.name.text);
          } else if (ts.isObjectBindingPattern(declaration.name)) {
            for (const element of declaration.name.elements) {
              if (!ts.isIdentifier(element.name)) continue;
              const importedName = element.propertyName
                ? propertyNameText(element.propertyName, sourceFile)
                : element.name.text;
              if (importedName)
                fileSymbols.imports.set(element.name.text, {
                  resolution,
                  importedName,
                });
            }
          }
        }
      }
      if (!ts.isIdentifier(declaration.name)) continue;
      const name = declaration.name.text;
      if (initializer && ts.isCallExpression(initializer)) {
        if (
          ts.isIdentifier(initializer.expression) &&
          (expressFactories.has(initializer.expression.text) ||
            expressRouterFactories.has(initializer.expression.text))
        )
          expressReceivers.add(name);
        if (
          ts.isPropertyAccessExpression(initializer.expression) &&
          ts.isIdentifier(initializer.expression.expression) &&
          expressFactories.has(initializer.expression.expression.text) &&
          initializer.expression.name.text === "Router"
        )
          expressReceivers.add(name);
      }
      if (
        initializer &&
        (ts.isArrowFunction(initializer) ||
          ts.isFunctionExpression(initializer))
      ) {
        const id = addDeclaration(
          "function",
          name,
          declaration,
          sourceFile,
          filePath,
          moduleId,
          fileSymbols,
        );
        counters.functions += 1;
        counters.cyclomaticComplexity += 1;
        functions.set(declaration, id);
        registerDirectExport(
          node,
          name,
          id,
          fileSymbols,
          moduleId,
          sourceFile,
          filePath,
        );
      }
    }
    return functions;
  }

  function handleExportDeclaration(
    node: ts.ExportDeclaration,
    sourceFile: ts.SourceFile,
    filePath: string,
    moduleId: string,
  ) {
    const evidence = sourcePosition(
      sourceFile,
      filePath,
      node.getStart(sourceFile),
      node.getEnd(),
    );
    if (node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
      const resolution = addModuleRelationship(
        moduleId,
        filePath,
        node.moduleSpecifier.text,
        "re-exports",
        node.moduleSpecifier,
        sourceFile,
      );
      if (resolution.kind === "internal") {
        if (node.exportClause && ts.isNamedExports(node.exportClause)) {
          for (const element of node.exportClause.elements)
            pendingReExports.push({
              file: filePath,
              targetFile: resolution.path,
              importedName: element.propertyName?.text ?? element.name.text,
              exportedName: element.name.text,
            });
        } else {
          pendingReExports.push({
            file: filePath,
            targetFile: resolution.path,
          });
        }
      }
      return;
    }
    if (node.exportClause && ts.isNamedExports(node.exportClause)) {
      for (const element of node.exportClause.elements)
        pendingExports.push({
          moduleId,
          file: filePath,
          localName: element.propertyName?.text ?? element.name.text,
          exportedName: element.name.text,
          evidence,
        });
    }
  }

  function registerCall(
    node: ts.CallExpression,
    sourceFile: ts.SourceFile,
    filePath: string,
    caller: string,
    currentClass: string | undefined,
    fileSymbols: FileSymbols,
  ) {
    const evidence = sourcePosition(
      sourceFile,
      filePath,
      node.expression.getStart(sourceFile),
      node.expression.getEnd(),
    );
    counters.calls += 1;
    if (ts.isIdentifier(node.expression)) {
      pendingCalls.push({
        caller,
        file: filePath,
        callee: node.expression.text,
        evidence,
        importBinding: fileSymbols.imports.get(node.expression.text),
      });
      return;
    }
    if (
      currentClass &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.expression.kind === ts.SyntaxKind.ThisKeyword
    ) {
      const methodName = node.expression.name.text;
      const target = fileSymbols.classMethods
        .get(currentClass)
        ?.get(methodName);
      if (target) {
        addEdge(caller, target, "calls", "verified", "syntax", [evidence]);
        return;
      }
      const unresolvedId = stableId(
        "unresolved-call",
        `${filePath}:this.${methodName}`,
      );
      addNode({
        id: unresolvedId,
        kind: "unresolved-reference",
        name: `this.${methodName}`,
        path: filePath,
        source: evidence,
      });
      addEdge(
        caller,
        unresolvedId,
        "calls",
        "unresolved",
        "syntax",
        [evidence],
        {
          specifier: `this.${methodName}`,
        },
      );
      noteCallDiagnostic(
        "call-unresolved",
        `Could not resolve this.${methodName}() to a declared method.`,
        filePath,
        evidence,
      );
      return;
    }
    noteCallDiagnostic(
      "call-unsupported",
      "This call is not an unambiguous identifier or this.method() call, so no static execution path was created.",
      filePath,
      evidence,
    );
  }

  function detectExpressRoute(
    node: ts.CallExpression,
    sourceFile: ts.SourceFile,
    filePath: string,
    moduleId: string,
    fileSymbols: FileSymbols,
    expressReceivers: ReadonlySet<string>,
  ) {
    if (
      !detection.metadata.frameworks.some(
        (framework) => framework.name === "express",
      )
    )
      return;
    if (!ts.isPropertyAccessExpression(node.expression)) return;
    const method = node.expression.name.text.toUpperCase();
    const receiver = node.expression.expression.getText(sourceFile);
    const route = node.arguments[0];
    if (
      !HTTP_METHODS.has(method) ||
      !expressReceivers.has(receiver) ||
      !route ||
      !ts.isStringLiteralLike(route)
    )
      return;
    const endpointId = stableId("api", `${method}:${route.text}:${filePath}`);
    const evidence = sourcePosition(
      sourceFile,
      filePath,
      node.getStart(sourceFile),
      node.getEnd(),
    );
    addNode({
      id: endpointId,
      kind: "api-endpoint",
      name: `${method} ${route.text}`,
      path: route.text,
      framework: "express",
      metadata: { method, route: route.text },
      source: evidence,
    });
    counters.apiEndpoints += 1;
    const handler = node.arguments.at(-1);
    if (handler && ts.isIdentifier(handler)) {
      const local = uniqueDeclaration(fileSymbols.declarations, handler.text);
      if (local)
        addEdge(
          local,
          endpointId,
          "handles-route",
          "inferred",
          "framework-convention",
          [evidence],
        );
      else
        pendingRouteHandlers.push({
          moduleId,
          endpointId,
          file: filePath,
          handlerName: handler.text,
          evidence,
          importBinding: fileSymbols.imports.get(handler.text),
        });
    } else
      addEdge(
        moduleId,
        endpointId,
        "handles-route",
        "inferred",
        "framework-convention",
        [evidence],
      );
  }

  /**
   * Runs after exports are resolved so `export { handler as GET }` and
   * re-exported handlers count. Route paths are matched relative to every
   * package directory that declares `next`, so monorepo apps are covered.
   */
  function detectNextRoutes(filePath: string, moduleId: string) {
    const fileSymbols = symbolsByFile.get(filePath);
    if (!fileSymbols) return;
    for (const appRoot of nextAppRoots) {
      if (appRoot && !filePath.startsWith(`${appRoot}/`)) continue;
      const relative = appRoot ? filePath.slice(appRoot.length + 1) : filePath;
      const appMatch = relative.match(
        /^(?:src\/)?app\/(?:(.*)\/)?route\.[cm]?[jt]s$/,
      );
      if (appMatch) {
        const route = nextRoutePath(appMatch[1] ?? "");
        for (const method of HTTP_METHODS) {
          const handler = fileSymbols.exports.get(method);
          if (!handler) continue;
          addNextEndpoint(method, route, handler);
        }
        return;
      }
      const pagesMatch = relative.match(
        /^(?:src\/)?pages\/api\/(.*)\.[cm]?[jt]sx?$/,
      );
      if (pagesMatch) {
        const route = nextRoutePath(pagesMatch[1] ?? "");
        addNextEndpoint(
          "ANY",
          `/api${route === "/" ? "" : route}`,
          fileSymbols.exports.get("default") ?? moduleId,
        );
        return;
      }
    }

    function addNextEndpoint(method: string, route: string, handler: string) {
      const endpointId = stableId("api", `${method}:${route}:${filePath}`);
      const evidence = nodes.get(handler)?.source ?? {
        file: filePath,
        line: 1,
        column: 1,
      };
      addNode({
        id: endpointId,
        kind: "api-endpoint",
        name: `${method} ${route}`,
        path: route,
        framework: "nextjs",
        metadata: { method, route },
        source: evidence,
      });
      addEdge(
        handler,
        endpointId,
        "handles-route",
        "inferred",
        "framework-convention",
        [evidence],
      );
      counters.apiEndpoints += 1;
    }
  }

  function resolvePendingRelationships() {
    for (const pending of pendingExports) {
      const symbols = symbolsByFile.get(pending.file);
      const target = symbols
        ? uniqueDeclaration(symbols.declarations, pending.localName)
        : undefined;
      if (!target || !symbols) continue;
      symbols.exports.set(pending.exportedName, target);
      addEdge(pending.moduleId, target, "exports", "verified", "syntax", [
        pending.evidence,
      ]);
    }
    for (let pass = 0; pass <= pendingReExports.length; pass += 1) {
      let changed = false;
      for (const pending of pendingReExports) {
        const source = symbolsByFile.get(pending.file);
        const target = symbolsByFile.get(pending.targetFile);
        if (!source || !target) continue;
        if (pending.importedName && pending.exportedName) {
          const targetId = target.exports.get(pending.importedName);
          if (targetId && !source.exports.has(pending.exportedName)) {
            source.exports.set(pending.exportedName, targetId);
            changed = true;
          }
          continue;
        }
        for (const [name, targetId] of target.exports) {
          if (source.exports.has(name)) continue;
          source.exports.set(name, targetId);
          changed = true;
        }
      }
      if (!changed) break;
    }
    for (const pending of pendingCalls) {
      const target = resolveSymbol(
        pending.file,
        pending.callee,
        pending.importBinding,
      );
      if (target) {
        addEdge(
          pending.caller,
          target,
          "calls",
          "verified",
          pending.importBinding ? "typescript-resolution" : "syntax",
          [pending.evidence],
        );
        continue;
      }
      const binding = pending.importBinding;
      const declarations =
        symbolsByFile.get(pending.file)?.declarations.get(pending.callee) ?? [];
      if (binding?.resolution.kind === "external") {
        noteCallDiagnostic(
          "call-unsupported",
          `Call to '${pending.callee}' targets external package '${binding.resolution.packageName}' and was not expanded into a local path.`,
          pending.file,
          pending.evidence,
        );
        continue;
      }
      if (
        binding?.resolution.kind === "internal" ||
        binding?.resolution.kind === "unresolved" ||
        declarations.length > 1
      ) {
        const unresolvedId = stableId(
          "unresolved-call",
          `${pending.file}:${pending.callee}`,
        );
        addNode({
          id: unresolvedId,
          kind: "unresolved-reference",
          name: pending.callee,
          path: pending.file,
          source: pending.evidence,
        });
        addEdge(
          pending.caller,
          unresolvedId,
          "calls",
          "unresolved",
          "syntax",
          [pending.evidence],
          { specifier: pending.callee },
        );
        noteCallDiagnostic(
          "call-unresolved",
          binding
            ? `Imported name '${pending.callee}' has no resolved local export.`
            : `Name '${pending.callee}' is ambiguous among ${declarations.length} local declarations.`,
          pending.file,
          pending.evidence,
        );
        continue;
      }
      noteCallDiagnostic(
        "call-unsupported",
        `Call to '${pending.callee}' does not resolve to a unique local or imported declaration, so no execution path was created.`,
        pending.file,
        pending.evidence,
      );
    }
    for (const pending of pendingRouteHandlers) {
      const target = resolveSymbol(
        pending.file,
        pending.handlerName,
        pending.importBinding,
      );
      if (target) {
        addEdge(
          target,
          pending.endpointId,
          "handles-route",
          "inferred",
          "framework-convention",
          [pending.evidence],
        );
        continue;
      }
      addEdge(
        pending.moduleId,
        pending.endpointId,
        "handles-route",
        "inferred",
        "framework-convention",
        [pending.evidence],
      );
      diagnostics.push({
        code: "route-handler-unresolved",
        severity: "info",
        message: `Route handler '${pending.handlerName}' did not resolve to a unique declaration; the route is attributed to its module.`,
        path: pending.file,
        source: pending.evidence,
      });
    }
    for (const pending of pendingInheritance) {
      const target = resolveSymbol(
        pending.file,
        pending.targetName,
        pending.importBinding,
      );
      if (target)
        addEdge(
          pending.source,
          target,
          "extends",
          "verified",
          pending.importBinding ? "typescript-resolution" : "syntax",
          [pending.evidence],
        );
      else
        diagnostics.push({
          code: "inheritance-unresolved",
          severity: "info",
          message: `Could not resolve base class '${pending.targetName}'.`,
          path: pending.file,
          source: pending.evidence,
        });
    }
  }

  function noteCallDiagnostic(
    code: "call-unresolved" | "call-unsupported",
    message: string,
    filePath: string,
    evidence: SourceReference,
  ) {
    const count = callDiagnosticsByFile.get(filePath) ?? 0;
    if (count >= 40) {
      if (count === 40)
        diagnostics.push({
          code: "call-diagnostics-truncated",
          severity: "info",
          message:
            "Additional unsupported or unresolved calls in this file were omitted after 40.",
          path: filePath,
        });
      callDiagnosticsByFile.set(filePath, count + 1);
      return;
    }
    callDiagnosticsByFile.set(filePath, count + 1);
    diagnostics.push({
      code,
      severity: "info",
      message,
      path: filePath,
      source: evidence,
    });
  }

  function resolveSymbol(
    file: string,
    name: string,
    importBinding?: ImportBinding,
  ): string | undefined {
    if (importBinding?.resolution.kind === "internal")
      return symbolsByFile
        .get(importBinding.resolution.path)
        ?.exports.get(importBinding.importedName);
    return uniqueDeclaration(symbolsByFile.get(file)?.declarations, name);
  }

  function addModuleRelationship(
    sourceModule: string,
    filePath: string,
    specifier: string,
    kind: "imports" | "dynamic-imports" | "re-exports",
    node: ts.Node,
    sourceFile: ts.SourceFile,
  ): ModuleResolution {
    const resolution = resolve(filePath, specifier);
    const evidence = sourcePosition(
      sourceFile,
      filePath,
      node.getStart(sourceFile),
      node.getEnd(),
    );
    if (resolution.kind === "internal") {
      addEdge(
        sourceModule,
        stableId("module", resolution.path),
        kind,
        "verified",
        resolution.provenance,
        [evidence],
        { specifier },
      );
    } else if (resolution.kind === "external") {
      const target = stableId("external", resolution.packageName);
      addNode({
        id: target,
        kind: "external-package",
        name: resolution.packageName,
        metadata: { specifier },
      });
      addEdge(
        sourceModule,
        target,
        kind,
        "verified",
        resolution.provenance,
        [evidence],
        { specifier },
      );
    } else {
      const target = stableId("unresolved", `${filePath}:${specifier}`);
      addNode({
        id: target,
        kind: "unresolved-reference",
        name: specifier,
        path: filePath,
        source: evidence,
      });
      addEdge(
        sourceModule,
        target,
        kind,
        "unresolved",
        resolution.provenance,
        [evidence],
        { specifier },
      );
      diagnostics.push({
        code: "module-unresolved",
        severity: "warning",
        message: `Could not resolve module '${specifier}'.`,
        path: filePath,
        source: evidence,
      });
    }
    return resolution;
  }

  function addDeclaration(
    kind: "function" | "class" | "interface" | "type" | "method",
    name: string,
    node: ts.Node,
    sourceFile: ts.SourceFile,
    filePath: string,
    parentId: string,
    fileSymbols: FileSymbols,
    classId?: string,
  ): string {
    const scope = classId
      ? `${classId.split(":").slice(1).join(":")}#${name}`
      : `${filePath}#${name}:${node.getStart(sourceFile)}`;
    const id = stableId(kind, scope);
    const source = sourcePosition(
      sourceFile,
      filePath,
      node.getStart(sourceFile),
      node.getEnd(),
    );
    addNode({
      id,
      kind,
      name,
      path: filePath,
      language: filePath.match(/\.[cm]?tsx?$/) ? "typescript" : "javascript",
      source,
    });
    addEdge(parentId, id, "declares", "verified", "syntax", [source]);
    const declarations = fileSymbols.declarations.get(name) ?? [];
    declarations.push(id);
    fileSymbols.declarations.set(name, declarations);
    return id;
  }

  function registerDirectExport(
    node: ts.Node & { modifiers?: ts.NodeArray<ts.ModifierLike> },
    name: string,
    id: string,
    symbols: FileSymbols,
    moduleId: string,
    sourceFile: ts.SourceFile,
    filePath: string,
  ) {
    if (!hasExportModifier(node)) return;
    const exportedName = hasDefaultModifier(node) ? "default" : name;
    symbols.exports.set(exportedName, id);
    addEdge(moduleId, id, "exports", "verified", "syntax", [
      sourcePosition(
        sourceFile,
        filePath,
        node.getStart(sourceFile),
        node.getEnd(),
      ),
    ]);
  }

  function registerImportBindings(
    clause: ts.ImportClause | undefined,
    resolution: ModuleResolution,
    imports: Map<string, ImportBinding>,
  ) {
    if (!clause) return;
    if (clause.name)
      imports.set(clause.name.text, { resolution, importedName: "default" });
    if (clause.namedBindings && ts.isNamespaceImport(clause.namedBindings))
      imports.set(clause.namedBindings.name.text, {
        resolution,
        importedName: "*",
      });
    if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
      for (const element of clause.namedBindings.elements)
        imports.set(element.name.text, {
          resolution,
          importedName: element.propertyName?.text ?? element.name.text,
        });
    }
  }

  function createEntryPointEdges(declared: readonly string[]): string[] {
    const entries = declared.filter((entry) =>
      nodes.has(stableId("module", entry)),
    );
    for (const entry of entries)
      addEdge(
        "repository:root",
        stableId("module", entry),
        "entry-point",
        "verified",
        "manifest",
        [],
      );
    return entries;
  }

  function addNode(node: GraphNode) {
    if (!nodes.has(node.id)) nodes.set(node.id, node);
  }

  function addEdge(
    source: string,
    target: string,
    kind: GraphEdgeKind,
    confidence: GraphEdge["confidence"],
    provenance: GraphEdge["provenance"],
    evidence: readonly SourceReference[],
    metadata?: GraphEdge["metadata"],
  ) {
    const identity = `${kind}:${source}->${target}:${metadata?.specifier ?? ""}`;
    const id = stableId("edge", identity);
    const existing = edges.get(id);
    if (existing) {
      if (evidence.length === 0) return;
      const seen = new Set(
        existing.evidence.map(
          (item) => `${item.file}:${item.line}:${item.column}`,
        ),
      );
      const additions = evidence.filter((item) => {
        const key = `${item.file}:${item.line}:${item.column}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      if (additions.length > 0)
        edges.set(id, {
          ...existing,
          evidence: [...existing.evidence, ...additions],
        });
      return;
    }
    edges.set(id, {
      id,
      source,
      target,
      kind,
      confidence,
      provenance,
      evidence,
      ...(metadata ? { metadata } : {}),
    });
  }
}

function emptyCounters(): ParsedRepository["counters"] {
  return {
    lines: 0,
    functions: 0,
    classes: 0,
    interfaces: 0,
    typeAliases: 0,
    methods: 0,
    calls: 0,
    moduleDependencies: 0,
    externalDependencies: 0,
    unresolvedReferences: 0,
    apiEndpoints: 0,
    cyclomaticComplexity: 0,
  };
}

function uniqueDeclaration(
  declarations: Map<string, string[]> | undefined,
  name: string,
): string | undefined {
  const candidates = declarations?.get(name);
  return candidates?.length === 1 ? candidates[0] : undefined;
}

function hasExportModifier(node: {
  modifiers?: ts.NodeArray<ts.ModifierLike>;
}): boolean {
  return (
    node.modifiers?.some(
      (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
    ) ?? false
  );
}
function hasDefaultModifier(node: {
  modifiers?: ts.NodeArray<ts.ModifierLike>;
}): boolean {
  return (
    node.modifiers?.some(
      (modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword,
    ) ?? false
  );
}
function isRequireCall(node: ts.Node): node is ts.CallExpression {
  return (
    ts.isCallExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === "require" &&
    node.arguments.length === 1
  );
}
function propertyNameText(
  name: ts.PropertyName,
  sourceFile: ts.SourceFile,
): string | undefined {
  return ts.isIdentifier(name) ||
    ts.isStringLiteralLike(name) ||
    ts.isNumericLiteral(name)
    ? name.text
    : name.getText(sourceFile);
}

function commonJsExportName(left: ts.Expression): string | undefined {
  if (!ts.isPropertyAccessExpression(left)) return undefined;
  if (ts.isIdentifier(left.expression) && left.expression.text === "exports")
    return left.name.text;
  if (
    left.name.text === "exports" &&
    ts.isIdentifier(left.expression) &&
    left.expression.text === "module"
  )
    return "default";
  return undefined;
}

function complexityIncrement(node: ts.Node): number {
  if (
    ts.isIfStatement(node) ||
    ts.isConditionalExpression(node) ||
    ts.isForStatement(node) ||
    ts.isForInStatement(node) ||
    ts.isForOfStatement(node) ||
    ts.isWhileStatement(node) ||
    ts.isDoStatement(node) ||
    ts.isCatchClause(node)
  )
    return 1;
  if (ts.isCaseClause(node)) return 1;
  if (
    ts.isBinaryExpression(node) &&
    [
      ts.SyntaxKind.AmpersandAmpersandToken,
      ts.SyntaxKind.BarBarToken,
      ts.SyntaxKind.QuestionQuestionToken,
    ].includes(node.operatorToken.kind)
  )
    return 1;
  return 0;
}

function nextRoutePath(value: string): string {
  const segments = value
    .split("/")
    .filter((segment) => segment && !/^\(.+\)$/.test(segment))
    .map((segment) =>
      segment === "index"
        ? ""
        : segment
            .replace(/^\[\.\.\.(.+)\]$/, "*$1")
            .replace(/^\[(.+)\]$/, ":$1"),
    )
    .filter(Boolean);
  return `/${segments.join("/")}`;
}

function countLines(text: string): number {
  return text.length === 0 ? 0 : text.split(/\r\n|\r|\n/).length;
}
function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted)
    throw signal.reason instanceof Error
      ? signal.reason
      : new DOMException("Analysis canceled", "AbortError");
}
function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
function compareDiagnostics(
  a: AnalysisDiagnostic,
  b: AnalysisDiagnostic,
): number {
  return `${a.path ?? ""}:${a.source?.line ?? 0}:${a.code}`.localeCompare(
    `${b.path ?? ""}:${b.source?.line ?? 0}:${b.code}`,
  );
}

function getParseDiagnostics(
  sourceFile: ts.SourceFile,
): readonly ts.Diagnostic[] {
  return hasParseDiagnostics(sourceFile) ? sourceFile.parseDiagnostics : [];
}

function hasParseDiagnostics(
  value: object,
): value is { parseDiagnostics: readonly ts.Diagnostic[] } {
  return "parseDiagnostics" in value && Array.isArray(value.parseDiagnostics);
}
