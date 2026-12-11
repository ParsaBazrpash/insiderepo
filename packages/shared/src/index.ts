export type Confidence = "certain" | "inferred" | "unknown";

export type SourceEvidence = {
  file: string;
  line: number;
  column?: number;
};

export type ArchitectureNode = {
  id: string;
  kind: "application" | "package" | "module" | "file";
  label: string;
  path: string;
  language?: string;
};

export type ArchitectureEdge = {
  id: string;
  source: string;
  target: string;
  kind: "contains" | "imports" | "calls";
  confidence: Confidence;
  evidence: SourceEvidence[];
};

export type ArchitectureGraph = {
  repository: string;
  generatedAt: string;
  nodes: ArchitectureNode[];
  edges: ArchitectureEdge[];
};
