export const GRAPH_SCHEMA_VERSION = "1.0.0" as const;

export type Confidence = "verified" | "inferred" | "unresolved";
export type Provenance =
  | "filesystem"
  | "syntax"
  | "typescript-resolution"
  | "manifest"
  | "framework-convention";

export type SourceReference = {
  file: string;
  line: number;
  column: number;
  endLine?: number;
  endColumn?: number;
};

export type GraphNodeKind =
  | "repository"
  | "directory"
  | "file"
  | "module"
  | "function"
  | "class"
  | "interface"
  | "type"
  | "method"
  | "api-endpoint"
  | "external-package"
  | "unresolved-reference";

export type GraphEdgeKind =
  | "contains"
  | "declares"
  | "imports"
  | "dynamic-imports"
  | "exports"
  | "re-exports"
  | "calls"
  | "extends"
  | "depends-on"
  | "handles-route"
  | "entry-point";

export type GraphNode = {
  id: string;
  kind: GraphNodeKind;
  name: string;
  path?: string;
  language?: "javascript" | "typescript";
  framework?: string;
  metadata?: Readonly<
    Record<string, string | number | boolean | readonly string[]>
  >;
  source?: SourceReference;
};

export type GraphEdge = {
  id: string;
  source: string;
  target: string;
  kind: GraphEdgeKind;
  confidence: Confidence;
  provenance: Provenance;
  evidence: readonly SourceReference[];
  metadata?: Readonly<Record<string, string | number | boolean>>;
};

export type AnalysisDiagnostic = {
  code: string;
  severity: "info" | "warning" | "error";
  message: string;
  path?: string;
  source?: SourceReference;
};

export type FrameworkDetection = {
  name: "nextjs" | "react" | "express" | "nodejs";
  confidence: Exclude<Confidence, "unresolved">;
  evidence: readonly string[];
};

export type WorkspacePackage = {
  name: string;
  path: string;
  version?: string;
  private: boolean;
};

export type RepositoryMetadata = {
  name: string;
  root: string;
  packageManager?: "pnpm" | "npm" | "yarn" | "bun";
  isMonorepo: boolean;
  workspaces: readonly WorkspacePackage[];
  frameworks: readonly FrameworkDetection[];
  entryPoints: readonly string[];
};

export type RepositoryStatistics = {
  discoveredFiles: number;
  analyzedFiles: number;
  skippedFiles: number;
  sourceBytes: number;
  lines: number;
  directories: number;
  functions: number;
  classes: number;
  interfaces: number;
  typeAliases: number;
  methods: number;
  calls: number;
  moduleDependencies: number;
  externalDependencies: number;
  unresolvedReferences: number;
  apiEndpoints: number;
  cyclomaticComplexity: number;
};

export type KnowledgeGraph = {
  schemaVersion: typeof GRAPH_SCHEMA_VERSION;
  analysisVersion: string;
  generatedAt: string;
  repository: RepositoryMetadata;
  statistics: RepositoryStatistics;
  nodes: readonly GraphNode[];
  edges: readonly GraphEdge[];
  diagnostics: readonly AnalysisDiagnostic[];
};

// Compatibility aliases retained while the UI migrates to live graphs.
export type SourceEvidence = SourceReference;
export type ArchitectureNode = GraphNode;
export type ArchitectureEdge = GraphEdge;
export type ArchitectureGraph = KnowledgeGraph;
