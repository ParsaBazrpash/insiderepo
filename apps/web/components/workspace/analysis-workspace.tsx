"use client";

import type { AnalysisProgress } from "@insiderepo/core";
import type {
  Confidence,
  GraphEdge,
  GraphNode,
  KnowledgeGraph,
} from "@insiderepo/shared";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  CircleAlert,
  CircleDot,
  Download,
  FileJson2,
  FolderGit2,
  Github,
  LoaderCircle,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Search,
  Settings2,
  SlidersHorizontal,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  GRAPH_MODES,
  availableModes,
  projectGraph,
  type GraphFilters,
  type GraphMode,
} from "../../lib/graph-view";
import { Brand } from "../brand";
import { ThemeToggle } from "../theme-toggle";
import { GraphCanvas } from "./graph-canvas";
import { NodeInspector } from "./node-inspector";
import { RepositorySidebar } from "./repository-sidebar";

type AnalysisResult = {
  graph: KnowledgeGraph;
  sources: Readonly<Record<string, string>>;
  sourceLimitReached: boolean;
  inputSource: "demo" | "local" | "github";
};

type StreamMessage =
  | { type: "progress"; progress: AnalysisProgress }
  | ({ type: "result" } & AnalysisResult)
  | { type: "error"; message: string; status: number };

const DEFAULT_FILTERS: GraphFilters = {
  confidence: new Set(["verified", "inferred", "unresolved"]),
  showExternal: true,
  showUnresolved: true,
  languages: new Set(["javascript", "typescript"]),
  detailLevel: 2,
};

export function AnalysisWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const repository = searchParams.get("repository") ?? "";
  const demo = searchParams.get("demo") === "1";
  const [result, setResult] = useState<AnalysisResult>();
  const [progress, setProgress] = useState<AnalysisProgress>();
  const [error, setError] = useState<string>();
  const [mode, setMode] = useState<GraphMode>("architecture");
  const [query, setQuery] = useState("");
  const [selectedNodeId, setSelectedNodeId] = useState<string>();
  const [selectedEdgeId, setSelectedEdgeId] = useState<string>();
  const [expandedGroups, setExpandedGroups] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const [filters, setFilters] = useState<GraphFilters>(DEFAULT_FILTERS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [leftWidth, setLeftWidth] = useState(260);
  const [rightWidth, setRightWidth] = useState(350);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | undefined>(undefined);

  const runAnalysis = useCallback(async () => {
    if (!repository && !demo) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setResult(undefined);
    setError(undefined);
    setProgress({ phase: "scanning", completed: 0 });
    setSelectedNodeId(undefined);
    setSelectedEdgeId(undefined);
    setMode("architecture");
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(demo ? { demo: true } : { repository }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const body: unknown = await response.json().catch(() => undefined);
        throw new Error(
          messageFromUnknown(body) ??
            `Analysis request failed (${response.status}).`,
        );
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const chunk = await reader.read();
        buffer += decoder.decode(chunk.value, { stream: !chunk.done });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line) continue;
          const message = parseStreamMessage(line);
          if (message.type === "progress") setProgress(message.progress);
          else if (message.type === "result") {
            setResult(message);
            setProgress({ phase: "complete", completed: 1, total: 1 });
          } else throw new Error(message.message);
        }
        if (chunk.done) break;
      }
    } catch (cause) {
      if (controller.signal.aborted) return;
      setError(
        cause instanceof Error
          ? cause.message
          : "Analysis failed unexpectedly.",
      );
    }
  }, [demo, repository]);

  useEffect(() => {
    void runAnalysis();
    return () => abortRef.current?.abort();
  }, [runAnalysis]);

  useEffect(() => {
    if (window.matchMedia("(max-width: 900px)").matches) {
      setLeftOpen(false);
      setRightOpen(false);
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
      if (event.key === "Escape") {
        setQuery("");
        setSettingsOpen(false);
      }
      if (
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        /^[1-7]$/.test(event.key)
      ) {
        const candidate = GRAPH_MODES[Number(event.key) - 1]?.id;
        if (
          candidate &&
          result &&
          availableModes(result.graph, selectedNodeId).has(candidate)
        )
          setMode(candidate);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [result, selectedNodeId]);

  const graph = result?.graph;
  const modes = useMemo(
    () =>
      graph ? availableModes(graph, selectedNodeId) : new Set<GraphMode>(),
    [graph, selectedNodeId],
  );
  const projection = useMemo(
    () =>
      graph
        ? projectGraph(graph, mode, filters, {
            selectedNodeId,
            expandedGroups,
            query,
          })
        : undefined,
    [expandedGroups, filters, graph, mode, query, selectedNodeId],
  );
  const selectedNode = graph?.nodes.find((node) => node.id === selectedNodeId);
  const selectedEdge = graph?.edges.find((edge) => edge.id === selectedEdgeId);
  const workspaceStyle: React.CSSProperties &
    Record<"--sidebar-width" | "--inspector-width", string> = {
    "--sidebar-width": `${leftWidth}px`,
    "--inspector-width": `${rightWidth}px`,
  };

  const selectNode = (id: string, preferredMode?: GraphMode) => {
    const node = graph?.nodes.find((candidate) => candidate.id === id);
    setSelectedNodeId(id);
    setSelectedEdgeId(undefined);
    setRightOpen(true);
    if (preferredMode) setMode(preferredMode);
    else if (node?.kind === "file") setMode("files");
    else if (node?.kind === "module") setMode("modules");
  };

  const exportGraph = () => {
    if (!graph) return;
    const blob = new Blob([`${JSON.stringify(graph, null, 2)}\n`], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${graph.repository.name.replace(/[^a-z0-9_-]+/gi, "-")}-graph.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  if (!repository && !demo)
    return <WorkspaceEmpty onDemo={() => router.push("/workspace?demo=1")} />;

  return (
    <main className="workspace-page">
      <header className="workspace-toolbar">
        <Link href="/" className="workspace-brand">
          <Brand compact />
        </Link>
        <span className="toolbar-divider" />
        <button
          className="repository-selector"
          type="button"
          onClick={() => router.push("/")}
          title="Choose another repository"
        >
          {result?.inputSource === "github" ? (
            <Github size={15} />
          ) : (
            <FolderGit2 size={15} />
          )}
          <span>
            {graph?.repository.name ?? (demo ? "inside-demo" : repository)}
          </span>
          <ChevronDown size={13} />
        </button>
        <span
          className={`analysis-state ${error ? "analysis-state--error" : progress?.phase === "complete" ? "analysis-state--ready" : ""}`}
        >
          {error ? (
            <CircleAlert size={12} />
          ) : progress?.phase === "complete" ? (
            <Check size={12} />
          ) : (
            <LoaderCircle size={12} className="spin" />
          )}
          {error
            ? "Analysis failed"
            : progress?.phase === "complete"
              ? "Analyzed locally"
              : phaseLabel(progress)}
        </span>
        {graph && (
          <select
            className="mode-selector"
            value={mode}
            onChange={(event) => {
              const nextMode = GRAPH_MODES.find(
                (item) => item.id === event.target.value,
              )?.id;
              if (nextMode) setMode(nextMode);
            }}
            aria-label="Graph mode"
          >
            {GRAPH_MODES.filter((item) => modes.has(item.id)).map((item) => (
              <option value={item.id} key={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        )}
        <div className="toolbar-search">
          <Search size={14} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search graph"
            aria-label="Search graph"
          />
          <kbd>⌘K</kbd>
        </div>
        <div className="toolbar-actions">
          <button
            className="icon-button"
            type="button"
            onClick={() => setLeftOpen((open) => !open)}
            aria-label="Toggle repository sidebar"
          >
            {leftOpen ? (
              <PanelLeftClose size={17} />
            ) : (
              <PanelLeftOpen size={17} />
            )}
          </button>
          <button
            className="icon-button"
            type="button"
            onClick={() => setRightOpen((open) => !open)}
            aria-label="Toggle inspector"
          >
            {rightOpen ? (
              <PanelRightClose size={17} />
            ) : (
              <PanelRightOpen size={17} />
            )}
          </button>
          <button
            className="button button--quiet button--toolbar"
            type="button"
            onClick={exportGraph}
            disabled={!graph}
          >
            <Download size={15} /> Export JSON
          </button>
          <div className="settings-wrap">
            <button
              className="icon-button"
              type="button"
              onClick={() => setSettingsOpen((open) => !open)}
              aria-label="Graph settings"
              aria-expanded={settingsOpen}
            >
              <Settings2 size={17} />
            </button>
            {settingsOpen && graph && (
              <GraphSettings filters={filters} onChange={setFilters} />
            )}
          </div>
          <ThemeToggle />
        </div>
      </header>

      {error ? (
        <WorkspaceError message={error} onRetry={() => void runAnalysis()} />
      ) : !graph || !projection ? (
        <WorkspaceLoading progress={progress} />
      ) : (
        <div
          className={`workspace-grid ${leftOpen ? "" : "workspace-grid--left-closed"} ${rightOpen ? "" : "workspace-grid--right-closed"}`}
          style={workspaceStyle}
        >
          {leftOpen && (
            <>
              <RepositorySidebar
                graph={graph}
                query={query}
                onQueryChange={setQuery}
                languages={filters.languages}
                onToggleLanguage={(language) =>
                  setFilters((current) => ({
                    ...current,
                    languages: toggleSet(current.languages, language),
                  }))
                }
                onSelectNode={(id) => selectNode(id, "files")}
                searchInputRef={searchInputRef}
              />
              <ResizeHandle
                side="left"
                value={leftWidth}
                onResize={(delta) =>
                  setLeftWidth((width) => clamp(width + delta, 210, 420))
                }
              />
            </>
          )}
          <section className="workspace-canvas">
            <div className="canvas-context">
              <div>
                <span>
                  {GRAPH_MODES.find((item) => item.id === mode)?.label}
                </span>
                <small>
                  {projection.nodes.length} nodes · {projection.edges.length}{" "}
                  relationships
                </small>
              </div>
              <div className="canvas-legend">
                <span>
                  <i className="legend-line legend-line--verified" /> Verified
                </span>
                <span>
                  <i className="legend-line legend-line--inferred" /> Inferred
                </span>
                <span>
                  <i className="legend-line legend-line--unresolved" />{" "}
                  Unresolved
                </span>
              </div>
            </div>
            <GraphCanvas
              projection={projection}
              selectedNodeId={selectedNodeId}
              selectedEdgeId={selectedEdgeId}
              expandedGroups={expandedGroups}
              onSelectNode={selectNode}
              onSelectEdge={(id) => {
                setSelectedEdgeId(id);
                setSelectedNodeId(undefined);
                setRightOpen(true);
              }}
              onToggleGroup={(id) =>
                setExpandedGroups((groups) => toggleSet(groups, id))
              }
            />
          </section>
          {rightOpen && (
            <>
              <ResizeHandle
                side="right"
                value={rightWidth}
                onResize={(delta) =>
                  setRightWidth((width) => clamp(width - delta, 300, 540))
                }
              />
              <NodeInspector
                graph={graph}
                sources={result.sources}
                selectedNode={selectedNode}
                selectedEdge={selectedEdge}
                onNavigate={selectNode}
                onShowImpact={(id) => {
                  setSelectedNodeId(id);
                  setMode("impact");
                }}
              />
            </>
          )}
        </div>
      )}
    </main>
  );
}

function GraphSettings({
  filters,
  onChange,
}: {
  filters: GraphFilters;
  onChange: React.Dispatch<React.SetStateAction<GraphFilters>>;
}) {
  const toggleConfidence = (confidence: Confidence) =>
    onChange((current) => ({
      ...current,
      confidence: toggleSet(current.confidence, confidence),
    }));
  return (
    <div className="settings-popover" role="dialog" aria-label="Graph settings">
      <div className="settings-title">
        <SlidersHorizontal size={15} />
        <strong>Graph settings</strong>
      </div>
      <label>
        Detail level
        <select
          value={filters.detailLevel}
          onChange={(event) => {
            const detailLevel = Number(event.target.value);
            if (detailLevel !== 1 && detailLevel !== 2 && detailLevel !== 3)
              return;
            onChange((current) => ({ ...current, detailLevel }));
          }}
        >
          <option value="1">Focused · 70 nodes</option>
          <option value="2">Balanced · 140 nodes</option>
          <option value="3">Detailed · 260 nodes</option>
        </select>
      </label>
      <fieldset>
        <legend>Confidence</legend>
        {(["verified", "inferred", "unresolved"] as const).map((value) => (
          <label className="filter-check" key={value}>
            <input
              type="checkbox"
              checked={filters.confidence.has(value)}
              onChange={() => toggleConfidence(value)}
            />
            <span>{value}</span>
          </label>
        ))}
      </fieldset>
      <label className="filter-check">
        <input
          type="checkbox"
          checked={filters.showExternal}
          onChange={() =>
            onChange((current) => ({
              ...current,
              showExternal: !current.showExternal,
            }))
          }
        />
        <span>External packages</span>
      </label>
      <label className="filter-check">
        <input
          type="checkbox"
          checked={filters.showUnresolved}
          onChange={() =>
            onChange((current) => ({
              ...current,
              showUnresolved: !current.showUnresolved,
            }))
          }
        />
        <span>Unresolved references</span>
      </label>
    </div>
  );
}

function ResizeHandle({
  side,
  value,
  onResize,
}: {
  side: "left" | "right";
  value: number;
  onResize: (delta: number) => void;
}) {
  const start = (clientX: number) => {
    let previous = clientX;
    const move = (event: PointerEvent) => {
      onResize(event.clientX - previous);
      previous = event.clientX;
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
  };
  return (
    <div
      className={`resize-handle resize-handle--${side}`}
      role="separator"
      aria-label={`Resize ${side} panel`}
      aria-orientation="vertical"
      aria-valuemin={side === "left" ? 210 : 300}
      aria-valuemax={side === "left" ? 420 : 540}
      aria-valuenow={value}
      tabIndex={0}
      onPointerDown={(event) => start(event.clientX)}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") onResize(-12);
        if (event.key === "ArrowRight") onResize(12);
      }}
    />
  );
}

function WorkspaceLoading({ progress }: { progress?: AnalysisProgress }) {
  const percentage = progress?.total
    ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
    : 12;
  return (
    <section className="workspace-state">
      <div className="analysis-loader">
        <CircleDot size={28} />
        <span className="analysis-loader__orbit" />
      </div>
      <h1>Building the architecture map</h1>
      <p>
        {phaseLabel(progress)}
        {progress?.currentPath ? ` · ${progress.currentPath}` : ""}
      </p>
      <div className="progress-track">
        <span style={{ width: `${percentage}%` }} />
      </div>
      <small>Source is parsed locally and never executed.</small>
    </section>
  );
}

function WorkspaceError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <section className="workspace-state workspace-state--error">
      <CircleAlert size={30} />
      <h1>We couldn’t analyze this repository</h1>
      <p>{message}</p>
      <div>
        <button
          className="button button--primary"
          type="button"
          onClick={onRetry}
        >
          <RefreshCw size={15} /> Try again
        </button>
        <Link className="button button--secondary" href="/">
          <ArrowLeft size={15} /> Choose another repository
        </Link>
      </div>
    </section>
  );
}

function WorkspaceEmpty({ onDemo }: { onDemo: () => void }) {
  return (
    <main className="workspace-page">
      <header className="workspace-toolbar">
        <Link href="/">
          <Brand compact />
        </Link>
        <div className="toolbar-actions">
          <ThemeToggle />
        </div>
      </header>
      <section className="workspace-state">
        <FileJson2 size={30} />
        <h1>Choose a repository to map</h1>
        <p>Analyze an absolute local path or a public GitHub repository.</p>
        <div>
          <Link className="button button--primary" href="/">
            <ArrowLeft size={15} /> Repository input
          </Link>
          <button
            className="button button--secondary"
            type="button"
            onClick={onDemo}
          >
            Open bundled demo
          </button>
        </div>
      </section>
    </main>
  );
}

function parseStreamMessage(line: string): StreamMessage {
  const value: unknown = JSON.parse(line);
  if (
    typeof value !== "object" ||
    value === null ||
    !("type" in value) ||
    typeof value.type !== "string"
  )
    throw new Error("The analysis server returned an invalid response.");
  if (
    value.type === "progress" &&
    "progress" in value &&
    isAnalysisProgress(value.progress)
  )
    return { type: "progress", progress: value.progress };
  if (
    value.type === "result" &&
    "graph" in value &&
    isKnowledgeGraph(value.graph) &&
    "sources" in value &&
    isSourceMap(value.sources) &&
    "sourceLimitReached" in value &&
    typeof value.sourceLimitReached === "boolean" &&
    "inputSource" in value &&
    isInputSource(value.inputSource)
  )
    return {
      type: "result",
      graph: value.graph,
      sources: value.sources,
      sourceLimitReached: value.sourceLimitReached,
      inputSource: value.inputSource,
    };
  if (
    value.type === "error" &&
    "message" in value &&
    typeof value.message === "string"
  )
    return {
      type: "error",
      message: value.message,
      status:
        "status" in value && typeof value.status === "number"
          ? value.status
          : 500,
    };
  throw new Error("The analysis server returned an invalid response.");
}

function isAnalysisProgress(value: unknown): value is AnalysisProgress {
  if (!isRecord(value)) return false;
  const phases: ReadonlySet<unknown> = new Set([
    "scanning",
    "detecting",
    "parsing",
    "resolving",
    "building",
    "complete",
  ]);
  return (
    phases.has(value.phase) &&
    typeof value.completed === "number" &&
    (value.total === undefined || typeof value.total === "number") &&
    (value.currentPath === undefined || typeof value.currentPath === "string")
  );
}

function isKnowledgeGraph(value: unknown): value is KnowledgeGraph {
  if (!isRecord(value) || !isRecord(value.repository)) return false;
  return (
    value.schemaVersion === "1.0.0" &&
    typeof value.analysisVersion === "string" &&
    typeof value.generatedAt === "string" &&
    typeof value.repository.name === "string" &&
    typeof value.repository.root === "string" &&
    isRecord(value.statistics) &&
    Array.isArray(value.nodes) &&
    value.nodes.every(isGraphNode) &&
    Array.isArray(value.edges) &&
    value.edges.every(isGraphEdge) &&
    Array.isArray(value.diagnostics)
  );
}

function isGraphNode(value: unknown): value is GraphNode {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.kind === "string" &&
    typeof value.name === "string"
  );
}

function isGraphEdge(value: unknown): value is GraphEdge {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.source === "string" &&
    typeof value.target === "string" &&
    typeof value.kind === "string" &&
    typeof value.confidence === "string" &&
    typeof value.provenance === "string" &&
    Array.isArray(value.evidence)
  );
}

function isSourceMap(
  value: unknown,
): value is Readonly<Record<string, string>> {
  return (
    isRecord(value) &&
    Object.values(value).every((item) => typeof item === "string")
  );
}

function isInputSource(value: unknown): value is AnalysisResult["inputSource"] {
  return value === "demo" || value === "local" || value === "github";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function messageFromUnknown(value: unknown): string | undefined {
  return typeof value === "object" &&
    value !== null &&
    "message" in value &&
    typeof value.message === "string"
    ? value.message
    : undefined;
}

function toggleSet<T>(values: ReadonlySet<T>, value: T): ReadonlySet<T> {
  const next = new Set(values);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

function phaseLabel(progress?: AnalysisProgress) {
  if (!progress) return "Preparing analysis";
  const labels: Record<AnalysisProgress["phase"], string> = {
    scanning: "Scanning files",
    detecting: "Detecting frameworks",
    parsing: "Parsing source",
    resolving: "Resolving relationships",
    building: "Building graph",
    complete: "Analysis complete",
  };
  return labels[progress.phase];
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}
