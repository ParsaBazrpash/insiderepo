export type SupportedLanguage = "javascript" | "typescript";

const LANGUAGE_BY_EXTENSION: Readonly<Record<string, SupportedLanguage>> = {
  ".js": "javascript",
  ".jsx": "javascript",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".ts": "typescript",
  ".tsx": "typescript",
  ".mts": "typescript",
  ".cts": "typescript",
};

export function detectSupportedLanguage(
  path: string,
): SupportedLanguage | undefined {
  const basename = path.split(/[\\/]/).at(-1) ?? path;
  const dotIndex = basename.lastIndexOf(".");
  if (dotIndex < 0) return undefined;
  return LANGUAGE_BY_EXTENSION[basename.slice(dotIndex).toLowerCase()];
}

export function isAnalyzablePath(path: string): boolean {
  const segments = path.split(/[\\/]/);
  const ignored = new Set([
    ".git",
    ".next",
    "coverage",
    "dist",
    "node_modules",
  ]);
  return (
    !segments.some((segment) => ignored.has(segment)) &&
    detectSupportedLanguage(path) !== undefined
  );
}
