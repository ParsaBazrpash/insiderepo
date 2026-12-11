import { useMemo } from "react";

const TOKEN_PATTERN =
  /(\/\/.*$|\/\*[\s\S]*?\*\/|`(?:\\.|[^`])*`|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|\b(?:abstract|async|await|break|case|catch|class|const|continue|default|delete|do|else|enum|export|extends|false|finally|for|from|function|if|implements|import|in|instanceof|interface|let|new|null|of|private|protected|public|readonly|return|static|super|switch|this|throw|true|try|type|typeof|undefined|var|void|while|yield)\b|\b\d+(?:\.\d+)?\b)/gm;

export function CodeViewer({
  code,
  file,
  highlightLine,
}: {
  code: string;
  file: string;
  highlightLine?: number;
}) {
  const lines = useMemo(() => code.split(/\r\n|\r|\n/), [code]);
  return (
    <div className="code-viewer" aria-label={`Source code for ${file}`}>
      <div className="code-viewer__header">
        <span className="language-dot" />
        <code>{file}</code>
        <span>{lines.length} lines</span>
      </div>
      <pre tabIndex={0}>
        {lines.map((line, index) => {
          const lineNumber = index + 1;
          return (
            <span
              className={`code-line ${highlightLine === lineNumber ? "code-line--highlighted" : ""}`}
              key={lineNumber}
            >
              <span className="code-line__number">{lineNumber}</span>
              <code>{highlightLineTokens(line)}</code>
            </span>
          );
        })}
      </pre>
    </div>
  );
}

function highlightLineTokens(line: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  for (const match of line.matchAll(TOKEN_PATTERN)) {
    const start = match.index;
    if (start > cursor) parts.push(line.slice(cursor, start));
    const token = match[0];
    parts.push(
      <span
        className={`token token--${tokenKind(token)}`}
        key={`${start}-${token}`}
      >
        {token}
      </span>,
    );
    cursor = start + token.length;
  }
  if (cursor < line.length) parts.push(line.slice(cursor));
  return parts;
}

function tokenKind(token: string) {
  if (token.startsWith("//") || token.startsWith("/*")) return "comment";
  if (token.startsWith('"') || token.startsWith("'") || token.startsWith("`"))
    return "string";
  if (/^\d/.test(token)) return "number";
  return "keyword";
}
