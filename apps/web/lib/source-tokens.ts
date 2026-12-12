export type SourceToken = {
  text: string;
  kind?: "comment" | "string" | "number" | "keyword";
};

/** Lines beyond this length (typically minified code) are shown as plain text. */
export const MAX_HIGHLIGHTED_LINE_LENGTH = 2_000;

// String alternatives exclude the backslash from the plain-character class so
// each character has exactly one way to match. Overlapping alternatives made
// an unterminated run of backslashes backtrack exponentially.
const TOKEN_PATTERN =
  /(\/\/.*$|\/\*[\s\S]*?\*\/|`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:abstract|async|await|break|case|catch|class|const|continue|default|delete|do|else|enum|export|extends|false|finally|for|from|function|if|implements|import|in|instanceof|interface|let|new|null|of|private|protected|public|readonly|return|static|super|switch|this|throw|true|try|type|typeof|undefined|var|void|while|yield)\b|\b\d+(?:\.\d+)?\b)/gm;

export function tokenizeSourceLine(line: string): SourceToken[] {
  if (line.length > MAX_HIGHLIGHTED_LINE_LENGTH) return [{ text: line }];
  const tokens: SourceToken[] = [];
  let cursor = 0;
  for (const match of line.matchAll(TOKEN_PATTERN)) {
    const start = match.index;
    if (start > cursor) tokens.push({ text: line.slice(cursor, start) });
    const text = match[0];
    tokens.push({ text, kind: tokenKind(text) });
    cursor = start + text.length;
  }
  if (cursor < line.length) tokens.push({ text: line.slice(cursor) });
  return tokens;
}

function tokenKind(token: string): NonNullable<SourceToken["kind"]> {
  if (token.startsWith("//") || token.startsWith("/*")) return "comment";
  if (token.startsWith('"') || token.startsWith("'") || token.startsWith("`"))
    return "string";
  if (/^\d/.test(token)) return "number";
  return "keyword";
}
