import type {
  AnalysisDiagnostic,
  FrameworkDetection,
  GraphEdge,
  GraphNode,
  RepositoryMetadata,
  RepositoryStatistics,
  WorkspacePackage,
} from "@insiderepo/shared";

export type SupportedLanguage = "javascript" | "typescript";

export type ScanLimits = {
  maxFileBytes: number;
  maxRepositoryBytes: number;
  maxFiles: number;
  maxDirectories: number;
};

export type ScanOptions = {
  exclusions?: readonly string[];
  includeHidden?: boolean;
  followSymbolicLinks?: boolean;
  limits?: Partial<ScanLimits>;
  signal?: AbortSignal;
  onProgress?: (progress: AnalysisProgress) => void;
};

export type AnalysisProgress = {
  phase:
    | "scanning"
    | "detecting"
    | "parsing"
    | "resolving"
    | "building"
    | "complete";
  completed: number;
  total?: number;
  currentPath?: string;
};

export type InventoryFile = {
  path: string;
  absolutePath: string;
  size: number;
  language?: SupportedLanguage;
};

export type RepositoryInventory = {
  root: string;
  files: readonly InventoryFile[];
  directories: readonly string[];
  totalBytes: number;
  skippedFiles: number;
  diagnostics: readonly AnalysisDiagnostic[];
};

export type RepositoryDetection = {
  metadata: RepositoryMetadata;
  packageManifests: ReadonlyMap<string, PackageManifest>;
  tsconfigPaths: readonly string[];
};

export type PackageManifest = {
  name?: string;
  version?: string;
  private?: boolean;
  type?: string;
  main?: string;
  module?: string;
  types?: string;
  bin?: string | Readonly<Record<string, string>>;
  workspaces?: string[] | { packages?: string[] };
  dependencies?: Readonly<Record<string, string>>;
  devDependencies?: Readonly<Record<string, string>>;
  peerDependencies?: Readonly<Record<string, string>>;
  scripts?: Readonly<Record<string, string>>;
};

export type ParsedRepository = {
  nodes: readonly GraphNode[];
  edges: readonly GraphEdge[];
  diagnostics: readonly AnalysisDiagnostic[];
  entryPoints: readonly string[];
  counters: Pick<
    RepositoryStatistics,
    | "lines"
    | "functions"
    | "classes"
    | "interfaces"
    | "typeAliases"
    | "methods"
    | "calls"
    | "moduleDependencies"
    | "externalDependencies"
    | "unresolvedReferences"
    | "apiEndpoints"
    | "cyclomaticComplexity"
  >;
};

export type AnalyzerCapabilities = {
  languages: readonly SupportedLanguage[];
  frameworks: readonly FrameworkDetection["name"][];
  relationships: readonly GraphEdge["kind"][];
  safeRepositoryReading: true;
  executesRepositoryCode: false;
};

export type DetectedWorkspace = WorkspacePackage;
