import path from "node:path";

export function toPosixPath(value: string): string {
  return value.split(path.sep).join("/");
}

export function stableId(kind: string, identity: string): string {
  return `${kind}:${identity.replaceAll("\\", "/")}`;
}

export function isWithinRoot(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return (
    relative === "" ||
    (relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative))
  );
}

export function sourcePosition(
  sourceFile: {
    getLineAndCharacterOfPosition(position: number): {
      line: number;
      character: number;
    };
  },
  file: string,
  start: number,
  end?: number,
) {
  const from = sourceFile.getLineAndCharacterOfPosition(start);
  const to =
    end === undefined
      ? undefined
      : sourceFile.getLineAndCharacterOfPosition(end);
  return {
    file,
    line: from.line + 1,
    column: from.character + 1,
    ...(to ? { endLine: to.line + 1, endColumn: to.character + 1 } : {}),
  };
}
