"use client";

import { useMemo, useState } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import {
  Boxes,
  ChevronDown,
  CircleDot,
  Code2,
  Command,
  FileCode2,
  FolderGit2,
  Github,
  Layers3,
  LockKeyhole,
  PanelLeftClose,
  Search,
  Sparkles,
} from "lucide-react";

type MapNodeData = {
  label: string;
  description: string;
  kind: "app" | "package" | "module";
  files: number;
  accent: string;
};

const nodes: Node<MapNodeData>[] = [
  {
    id: "web",
    position: { x: 60, y: 120 },
    data: {
      label: "apps/web",
      description: "Next.js application",
      kind: "app",
      files: 7,
      accent: "#8b5cf6",
    },
    type: "mapNode",
  },
  {
    id: "shared",
    position: { x: 440, y: 36 },
    data: {
      label: "packages/shared",
      description: "Graph contracts",
      kind: "package",
      files: 1,
      accent: "#06b6d4",
    },
    type: "mapNode",
  },
  {
    id: "analyzer",
    position: { x: 440, y: 238 },
    data: {
      label: "packages/analyzer",
      description: "Static analysis core",
      kind: "package",
      files: 2,
      accent: "#f59e0b",
    },
    type: "mapNode",
  },
  {
    id: "detection",
    position: { x: 820, y: 238 },
    data: {
      label: "Language detection",
      description: "JS / TS path classifier",
      kind: "module",
      files: 1,
      accent: "#10b981",
    },
    type: "mapNode",
  },
];

const edges: Edge[] = [
  {
    id: "web-shared",
    source: "web",
    target: "shared",
    animated: true,
    label: "imports",
  },
  {
    id: "analyzer-shared",
    source: "analyzer",
    target: "shared",
    label: "imports",
  },
  {
    id: "analyzer-detection",
    source: "analyzer",
    target: "detection",
    label: "contains",
  },
];

function MapNode({ data, selected }: NodeProps<Node<MapNodeData>>) {
  return (
    <div className={`map-node ${selected ? "map-node--selected" : ""}`}>
      <Handle type="target" position={Position.Left} />
      <div
        className="map-node__icon"
        style={{ color: data.accent, backgroundColor: `${data.accent}18` }}
      >
        {data.kind === "app" ? (
          <Layers3 size={20} />
        ) : data.kind === "package" ? (
          <Boxes size={20} />
        ) : (
          <Code2 size={20} />
        )}
      </div>
      <div className="map-node__body">
        <span className="map-node__label">{data.label}</span>
        <span className="map-node__description">{data.description}</span>
      </div>
      <span className="map-node__count">{data.files}</span>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

const nodeTypes = { mapNode: MapNode };

export function ArchitectureWorkspace() {
  const [query, setQuery] = useState("");
  const [panelOpen, setPanelOpen] = useState(true);
  const [selectedNode, setSelectedNode] = useState<Node<MapNodeData> | null>(
    nodes[2] ?? null,
  );

  const visibleNodes = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return nodes;
    return nodes.map((node) => ({
      ...node,
      hidden: !`${node.data.label} ${node.data.description}`
        .toLowerCase()
        .includes(normalized),
    }));
  }, [query]);

  return (
    <main className="workspace-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand__mark">
            <CircleDot size={19} />
          </div>
          <span>InsideRepo</span>
          <span className="alpha-badge">ALPHA</span>
        </div>
        <button className="repo-switcher" type="button">
          <FolderGit2 size={16} /> insiderepo / main <ChevronDown size={14} />
        </button>
        <div className="topbar__actions">
          <span className="privacy-note">
            <LockKeyhole size={13} /> Local only
          </span>
          <a
            className="icon-button"
            href="https://github.com"
            aria-label="Open GitHub"
          >
            <Github size={18} />
          </a>
        </div>
      </header>

      <div className={`workspace ${panelOpen ? "" : "workspace--collapsed"}`}>
        <aside className="sidebar">
          <div className="search-wrap">
            <Search size={15} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search architecture…"
              aria-label="Search architecture"
            />
            <kbd>
              <Command size={10} />K
            </kbd>
          </div>
          <nav className="nav-list" aria-label="Repository views">
            <button className="nav-item nav-item--active" type="button">
              <Layers3 size={17} />
              <span>Architecture</span>
              <span className="nav-count">4</span>
            </button>
            <button className="nav-item" type="button">
              <FileCode2 size={17} />
              <span>Files</span>
              <span className="nav-count">10</span>
            </button>
            <button className="nav-item" type="button">
              <Boxes size={17} />
              <span>Dependencies</span>
              <span className="nav-count">3</span>
            </button>
          </nav>
          <div className="sidebar__section">
            <p className="eyebrow">ANALYSIS</p>
            <div className="analysis-stat">
              <span>Languages</span>
              <strong>
                <i className="dot dot--blue" /> TypeScript
              </strong>
            </div>
            <div className="analysis-stat">
              <span>Framework</span>
              <strong>Next.js</strong>
            </div>
            <div className="analysis-stat">
              <span>Cycles</span>
              <strong className="success">0 found</strong>
            </div>
          </div>
          <div className="sidebar__footer">
            <Sparkles size={15} />
            <div>
              <strong>Your code stays here.</strong>
              <span>Analysis runs locally in this browser.</span>
            </div>
          </div>
        </aside>

        <section className="canvas-panel">
          <div className="canvas-toolbar">
            <button
              className="icon-button"
              onClick={() => setPanelOpen((open) => !open)}
              type="button"
              aria-label="Toggle sidebar"
            >
              <PanelLeftClose size={17} />
            </button>
            <span className="breadcrumb">
              <span>insiderepo</span> / Architecture overview
            </span>
            <div className="legend">
              <span>
                <i className="dot dot--purple" /> Application
              </span>
              <span>
                <i className="dot dot--cyan" /> Package
              </span>
              <span>
                <i className="dot dot--green" /> Module
              </span>
            </div>
          </div>
          <ReactFlow
            nodes={visibleNodes}
            edges={edges}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.22 }}
            minZoom={0.35}
            maxZoom={1.8}
            onNodeClick={(_, node) => setSelectedNode(node)}
            proOptions={{ hideAttribution: true }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={22}
              size={1}
              color="#30303a"
            />
            <Controls position="bottom-left" showInteractive={false} />
            <MiniMap
              position="bottom-right"
              pannable
              zoomable
              nodeColor={(node) => node.data.accent as string}
              maskColor="rgba(10, 10, 15, .76)"
            />
          </ReactFlow>
        </section>

        <aside className="inspector">
          {selectedNode ? (
            <>
              <p className="eyebrow">SELECTED NODE</p>
              <div className="inspector__title">
                <div
                  className="map-node__icon"
                  style={{
                    color: selectedNode.data.accent,
                    backgroundColor: `${selectedNode.data.accent}18`,
                  }}
                >
                  <Boxes size={20} />
                </div>
                <div>
                  <h2>{selectedNode.data.label}</h2>
                  <p>{selectedNode.data.description}</p>
                </div>
              </div>
              <div className="property-list">
                <div>
                  <span>Type</span>
                  <strong>{selectedNode.data.kind}</strong>
                </div>
                <div>
                  <span>Files</span>
                  <strong>{selectedNode.data.files}</strong>
                </div>
                <div>
                  <span>Confidence</span>
                  <strong className="success">Certain</strong>
                </div>
              </div>
              <div className="evidence-card">
                <div>
                  <FileCode2 size={15} />
                  <strong>Source evidence</strong>
                </div>
                <code>
                  {selectedNode.data.kind === "package"
                    ? "package.json:2"
                    : "app/page.tsx:1"}
                </code>
                <p>
                  Relationship derived from a declared workspace or source
                  import.
                </p>
              </div>
              <button className="primary-button" type="button">
                <Code2 size={15} /> View source
              </button>
            </>
          ) : (
            <p>Select a node to inspect it.</p>
          )}
        </aside>
      </div>
    </main>
  );
}
