import type {
  AnalysisProgress,
  RepositoryImportProgress,
} from "@insiderepo/core";

export type ProgressStream = {
  write: (text: string) => unknown;
  isTTY?: boolean;
  columns?: number;
};

export type ProgressReporter = {
  import: (progress: RepositoryImportProgress) => void;
  analysis: (progress: AnalysisProgress) => void;
  message: (text: string) => void;
  finish: () => void;
};

const IMPORT_LABELS: Record<RepositoryImportProgress["phase"], string> = {
  validating: "Validating repository",
  downloading: "Downloading archive",
  extracting: "Extracting archive",
  complete: "Repository ready",
};

const ANALYSIS_LABELS: Record<AnalysisProgress["phase"], string> = {
  scanning: "Scanning files",
  detecting: "Detecting project structure",
  parsing: "Parsing sources",
  resolving: "Resolving relationships",
  building: "Building graph",
  complete: "Analysis complete",
};

export function createProgressReporter(
  stream: ProgressStream,
  options: { now?: () => number; intervalMs?: number } = {},
): ProgressReporter {
  const now = options.now ?? Date.now;
  const intervalMs = options.intervalMs ?? 80;
  const interactive = stream.isTTY === true;
  let activeLine = false;
  let lastPhase: string | undefined;
  let lastDraw = 0;

  const clear = () => {
    if (!activeLine) return;
    stream.write("\r\u001B[2K");
    activeLine = false;
  };

  const report = (phaseKey: string, line: string, terminal: boolean) => {
    const phaseChanged = phaseKey !== lastPhase;
    lastPhase = phaseKey;
    if (!interactive) {
      if (phaseChanged) stream.write(`${line}\n`);
      return;
    }
    const time = now();
    if (!phaseChanged && !terminal && time - lastDraw < intervalMs) return;
    lastDraw = time;
    clear();
    if (terminal) {
      stream.write(`${line}\n`);
      return;
    }
    stream.write(truncate(line, (stream.columns ?? 80) - 1));
    activeLine = true;
  };

  return {
    import(progress) {
      report(
        `import:${progress.phase}`,
        `${IMPORT_LABELS[progress.phase]}${importDetail(progress)}`,
        progress.phase === "complete",
      );
    },
    analysis(progress) {
      const detail =
        progress.total === undefined
          ? progress.completed > 0
            ? ` ${progress.completed.toLocaleString()}`
            : ""
          : progress.phase === "complete" || progress.phase === "building"
            ? ""
            : ` ${progress.completed.toLocaleString()}/${progress.total.toLocaleString()}`;
      const currentPath =
        interactive && progress.currentPath ? ` ${progress.currentPath}` : "";
      report(
        `analysis:${progress.phase}`,
        `${ANALYSIS_LABELS[progress.phase]}${detail}${currentPath}`,
        progress.phase === "complete",
      );
    },
    message(text) {
      clear();
      stream.write(`${text}\n`);
    },
    finish() {
      clear();
    },
  };
}

function importDetail(progress: RepositoryImportProgress): string {
  if (progress.phase === "downloading")
    return progress.total === undefined
      ? ` ${formatBytes(progress.completed)}`
      : ` ${formatBytes(progress.completed)} of ${formatBytes(progress.total)}`;
  if (progress.phase === "extracting" && progress.completed > 0)
    return ` ${progress.completed.toLocaleString()} entries`;
  return "";
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function truncate(text: string, width: number): string {
  if (width < 10 || text.length <= width) return text;
  return `${text.slice(0, width - 1)}…`;
}
