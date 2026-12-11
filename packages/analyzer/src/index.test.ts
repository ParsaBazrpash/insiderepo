import { describe, expect, it } from "vitest";
import { detectSupportedLanguage, isAnalyzablePath } from "./index";

describe("language detection", () => {
  it("recognizes supported JavaScript and TypeScript files", () => {
    expect(detectSupportedLanguage("src/view.tsx")).toBe("typescript");
    expect(detectSupportedLanguage("scripts/build.MJS")).toBe("javascript");
  });

  it("does not claim unsupported languages", () => {
    expect(detectSupportedLanguage("main.py")).toBeUndefined();
  });

  it("excludes generated and dependency directories", () => {
    expect(isAnalyzablePath("src/index.ts")).toBe(true);
    expect(isAnalyzablePath("node_modules/tool/index.js")).toBe(false);
    expect(isAnalyzablePath("dist/index.js")).toBe(false);
  });
});
