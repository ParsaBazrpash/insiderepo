export { analyzeRepository } from "./repository-analyzer";
export { detectSupportedLanguage, isAnalyzablePath } from "./language";
export { scanRepository, DEFAULT_SCAN_LIMITS, ScanLimitError } from "./scanner";
export { detectRepository } from "./repository-detection";
export { analyzeTypeScriptRepository } from "./typescript-analyzer";
export { isWithinRoot } from "./path-utils";
export { readRepositoryText, UnsafeFileError } from "./safe-read";
export type {
  AnalysisProgress,
  AnalyzerCapabilities,
  InventoryFile,
  PackageManifest,
  RepositoryDetection,
  RepositoryInventory,
  ScanLimits,
  ScanOptions,
  SupportedLanguage,
} from "./types";
