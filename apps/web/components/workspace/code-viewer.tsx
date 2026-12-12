import { useMemo } from "react";
import { tokenizeSourceLine } from "../../lib/source-tokens";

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
  let offset = 0;
  return tokenizeSourceLine(line).map((token) => {
    const key = offset;
    offset += token.text.length;
    return token.kind ? (
      <span className={`token token--${token.kind}`} key={key}>
        {token.text}
      </span>
    ) : (
      token.text
    );
  });
}
