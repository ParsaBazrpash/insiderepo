import { describe, expect, it } from "vitest";
import {
  MAX_HIGHLIGHTED_LINE_LENGTH,
  tokenizeSourceLine,
} from "./source-tokens";

describe("source line tokenizer", () => {
  it("classifies keywords, strings, numbers, and comments", () => {
    const tokens = tokenizeSourceLine(
      'const value = "a\\"b" + 42; // note',
    ).filter((token) => token.kind);
    expect(tokens).toEqual([
      { text: "const", kind: "keyword" },
      { text: '"a\\"b"', kind: "string" },
      { text: "42", kind: "number" },
      { text: "// note", kind: "comment" },
    ]);
  });

  it("stays linear on unterminated strings full of backslashes", () => {
    for (const quote of ['"', "'", "`"]) {
      const line = `${quote}${"\\\\".repeat(900)}x`;
      const started = performance.now();
      const tokens = tokenizeSourceLine(line);
      expect(performance.now() - started).toBeLessThan(250);
      expect(tokens.map((token) => token.text).join("")).toBe(line);
    }
  });

  it("does not highlight very long lines", () => {
    const line = "a".repeat(MAX_HIGHLIGHTED_LINE_LENGTH + 1);
    expect(tokenizeSourceLine(line)).toEqual([{ text: line }]);
  });
});
