"use client";

import type { AnalysisProgress } from "@insiderepo/core";
import {
  exportDiagramJson,
  exportMermaid,
  exportSvg,
  onboardingDiagram,
  type ArchitectureComparison,
  type DiagramExportInput,
} from "@insiderepo/graph";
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
  modeForNode,
  projectGraph,
  type GraphFilters,
  type GraphMode,
  type GraphProjection,
} from "../../lib/graph-view";
import { downloadPng, downloadText } from "../../lib/diagram-download";
import { Brand } from "../brand";
import { ThemeToggle } from "../theme-toggle";
import { ArchitectureCompare } from "./architecture-compare";
import { GraphCanvas } from "./graph-canvas";
import { NodeInspector } from "./node-inspector";
import { OnboardingGuideView } from "./onboarding-guide";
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
  impactDepth: 6,
  callDepth: 6,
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
  const [focusedPathId, setFocusedPathId] = useState<string>();
  const [comparison, setComparison] = useState<ArchitectureComparison>();
  const [comparePending, setComparePending] = useState(false);
  const [compareError, setCompareError] = useState<string>();
  const [exportOpen, setExportOpen] = useState(false);
  const [exportError, setExportError] = useState<string>();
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
    setFocusedPathId(undefined);
    setComparison(undefined);
    setCompareError(undefined);
    setMode("architecture");
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          demo
            ? { demo: true }
            : { repository, exclusions: searchParams.getAll("exclude") },
        ),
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
      let received = false;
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
            received = true;
            setResult(message);
            setProgress({ phase: "complete", completed: 1, total: 1 });
          } else throw new Error(message.message);
        }
        if (chunk.done) break;
      }
      if (!received)
        throw new Error(
          "The analysis server closed the connection before sending a result.",
        );
    } catch (cause) {
      if (controller.signal.aborted) return;
      setError(
        cause instanceof Error
          ? cause.message
          : "Analysis failed unexpectedly.",
      );
    }
  }, [demo, repository, searchParams]);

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
        setSettingsOpen(false);
        setExportOpen(false);
        if (!isEditableTarget(event.target)) setQuery("");
      }
      if (
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isEditableTarget(event.target) &&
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
            focusedPathId,
          })
        : undefined,
    [
      expandedGroups,
      filters,
      focusedPathId,
      graph,
      mode,
      query,
      selectedNodeId,
    ],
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
    setFocusedPathId(undefined);
    setRightOpen(true);
    if (preferredMode) setMode(preferredMode);
    else if (node) setMode(modeForNode(node));
  };

  const runCompare = async (base: string, head: string) => {
    if (!repository) return;
    setComparePending(true);
    setCompareError(undefined);
    try {
      const response = await fetch("/api/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repository, base, head }),
      });
      const body: unknown = await response.json().catch(() => undefined);
      if (!response.ok || !isArchitectureComparison(body)) {
        setCompareError(messageFromUnknown(body) ?? "Comparison failed.");
        setComparison(undefined);
        return;
      }
      setComparison(body);
    } catch (cause) {
      setCompareError(
        cause instanceof Error ? cause.message : "Comparison failed.",
      );
    } finally {
      setComparePending(false);
    }
  };

  const exportCurrentView = (format: "mermaid" | "svg" | "png" | "json") => {
    if (!graph || !projection) return;
    const input = diagramInput(
      graph,
      projection,
      mode,
      filters,
      query,
      selectedNodeId,
      comparison,
    );
    const base = graph.repository.name.replace(/[^a-z0-9_-]+/gi, "-");
    if (format === "mermaid")
      downloadText(`${base}.mmd`, exportMermaid(input), "text/vnd.mermaid");
    else if (format === "svg")
      downloadText(`${base}.svg`, exportSvg(input), "image/svg+xml");
    else if (format === "json")
      downloadText(
        `${base}-view.json`,
        exportDiagramJson(input),
        "application/json",
      );
    else {
      setExportError(undefined);
      void downloadPng(`${base}.png`, exportSvg(input))
        .then(() => setExportOpen(false))
        .catch((cause: unknown) =>
          setExportError(
            cause instanceof Error ? cause.message : "PNG export failed.",
          ),
        );
      return;
    }
    setExportError(undefined);
    setExportOpen(false);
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
          <div className="export-wrap">
            <button
              className="button button--quiet button--toolbar"
              type="button"
              aria-label="Export diagram"
              aria-expanded={exportOpen}
              disabled={!graph}
              onClick={() => setExportOpen((open) => !open)}
            >
              <Download size={15} /> Export
            </button>
            {exportOpen && graph && (
              <div
                className="settings-popover export-menu"
                role="menu"
                aria-label="Diagram export"
              >
                {(
                  [
                    ["mermaid", "Mermaid"],
                    ["svg", "SVG"],
                    ["png", "PNG"],
                    ["json", "JSON"],
                  ] as const
                ).map(([format, label]) => (
                  <button
                    key={format}
                    type="button"
                    role="menuitem"
                    onClick={() => exportCurrentView(format)}
                  >
                    {label}
                  </button>
                ))}
                <p>
                  Exports the current filtered view, not the full repository.
                </p>
                {exportError && <p role="alert">{exportError}</p>}
              </div>
            )}
          </div>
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
                onSelectNode={(id) => selectNode(id)}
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
            {mode !== "guide" && mode !== "compare" && (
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
            )}
            {mode === "guide" ? (
              <OnboardingGuideView
                graph={graph}
                onSelectNode={(id) => selectNode(id)}
              />
            ) : mode === "compare" ? (
              <ArchitectureCompare
                repository={repository}
                inputSource={result.inputSource}
                comparison={comparison}
                pending={comparePending}
                error={compareError}
                onCompare={(base, head) => void runCompare(base, head)}
                onSelectNode={(id) => selectNode(id)}
              />
            ) : (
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
            )}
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
                onShowPaths={(id) => {
                  setSelectedNodeId(id);
                  setMode("paths");
                }}
                impactDepth={filters.impactDepth}
                callDepth={filters.callDepth}
                onImpactDepth={(depth) =>
                  setFilters((current) => ({
                    ...current,
                    impactDepth: clampDepth(depth),
                  }))
                }
                onCallDepth={(depth) =>
                  setFilters((current) => ({
                    ...current,
                    callDepth: clampDepth(depth),
                  }))
                }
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
      <label>
        Impact depth
        <input
          type="number"
          min={1}
          max={12}
          value={filters.impactDepth}
          aria-label="Impact traversal depth"
          onChange={(event) => {
            const impactDepth = clampDepth(Number(event.target.value));
            onChange((current) => ({ ...current, impactDepth }));
          }}
        />
      </label>
      <label>
        Call path depth
        <input
          type="number"
          min={1}
          max={12}
          value={filters.callDepth}
          aria-label="Call path depth"
          onChange={(event) => {
            const callDepth = clampDepth(Number(event.target.value));
            onChange((current) => ({ ...current, callDepth }));
          }}
        />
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

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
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

function clampDepth(value: number) {
  if (!Number.isFinite(value)) return 6;
  return clamp(Math.trunc(value), 1, 12);
}

function isArchitectureComparison(
  value: unknown,
): value is ArchitectureComparison {
  return (
    isRecord(value) &&
    Array.isArray(value.addedFiles) &&
    Array.isArray(value.removedFiles) &&
    Array.isArray(value.addedSymbols) &&
    Array.isArray(value.removedSymbols) &&
    Array.isArray(value.changedDependencies) &&
    Array.isArray(value.addedRelationships) &&
    Array.isArray(value.removedRelationships) &&
    Array.isArray(value.introducedCycles) &&
    isRecord(value.projection) &&
    Array.isArray(value.projection.nodes) &&
    Array.isArray(value.projection.edges) &&
    typeof value.limitation === "string"
  );
}

function diagramInput(
  graph: KnowledgeGraph,
  projection: GraphProjection,
  mode: GraphMode,
  filters: GraphFilters,
  query: string,
  selectedNodeId: string | undefined,
  comparison: ArchitectureComparison | undefined,
): DiagramExportInput {
  const filtersRecord = {
    confidence: [...filters.confidence],
    showExternal: filters.showExternal,
    showUnresolved: filters.showUnresolved,
    languages: [...filters.languages],
    detailLevel: filters.detailLevel,
    impactDepth: filters.impactDepth,
    callDepth: filters.callDepth,
    ...(query ? { query } : {}),
    mode,
  };
  if (mode === "compare" && comparison)
    return {
      title: `${graph.repository.name} architecture changes`,
      nodes: comparison.projection.nodes,
      edges: comparison.projection.edges,
      ...(selectedNodeId ? { selectedNodeId } : {}),
      marks: comparisonMarks(comparison),
      note: comparison.limitation,
      filters: filtersRecord,
    };
  if (mode === "guide") {
    const diagram = onboardingDiagram(graph);
    return {
      title: `${graph.repository.name} onboarding map`,
      nodes: diagram.nodes,
      edges: diagram.edges,
      ...(selectedNodeId ? { selectedNodeId } : {}),
      note: "Evidence-backed onboarding map. Not an AI-generated summary.",
      filters: filtersRecord,
    };
  }
  return {
    title: `${graph.repository.name} ${mode} view`,
    nodes: projection.nodes,
    edges: projection.edges,
    ...(selectedNodeId ? { selectedNodeId } : {}),
    marks: projection.nodeMarks,
    ...(projection.notice ? { note: projection.notice } : {}),
    filters: filtersRecord,
  };
}

function comparisonMarks(comparison: ArchitectureComparison) {
  const marks = new Map<
    string,
    "added" | "removed" | "changed" | "impact" | "related-test" | "path"
  >();
  for (const node of comparison.projection.nodes) {
    const change = node.metadata?.change;
    if (change === "added" || change === "removed" || change === "changed")
      marks.set(node.id, change);
  }
  return marks;
}
