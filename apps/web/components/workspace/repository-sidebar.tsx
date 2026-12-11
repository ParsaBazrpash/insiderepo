"use client";

import {
  GraphSearchIndex,
  SEARCH_KINDS,
  type SearchKind,
} from "@insiderepo/graph";
import type { KnowledgeGraph } from "@insiderepo/shared";
import {
  Box,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileJson2,
  Folder,
  FolderOpen,
  Layers3,
  Search,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { buildFileTree, type FileTreeNode } from "../../lib/graph-view";

export function RepositorySidebar({
  graph,
  query,
  onQueryChange,
  languages,
  onToggleLanguage,
  onSelectNode,
  searchInputRef,
}: {
  graph: KnowledgeGraph;
  query: string;
  onQueryChange: (value: string) => void;
  languages: ReadonlySet<"javascript" | "typescript">;
  onToggleLanguage: (language: "javascript" | "typescript") => void;
  onSelectNode: (id: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
}) {
  const tree = useMemo(() => buildFileTree(graph), [graph]);
  const searchIndex = useMemo(() => new GraphSearchIndex(graph), [graph]);
  const [kinds, setKinds] = useState<ReadonlySet<SearchKind>>(
    () => new Set(SEARCH_KINDS),
  );
  const [activeHit, setActiveHit] = useState(0);
  const hits = useMemo(
    () => searchIndex.search(query, { kinds: [...kinds], limit: 30 }),
    [kinds, query, searchIndex],
  );
  useEffect(() => {
    setActiveHit(0);
  }, [query, kinds]);
  const modules = useMemo(
    () =>
      graph.nodes
        .filter((node) => node.kind === "module")
        .filter((node) => !node.language || languages.has(node.language))
        .filter((node) =>
          query
            ? `${node.name} ${node.path ?? ""}`
                .toLowerCase()
                .includes(query.toLowerCase())
            : true,
        )
        .slice(0, 80),
    [graph.nodes, languages, query],
  );

  return (
    <aside className="repository-sidebar" aria-label="Repository explorer">
      <div className="sidebar-search">
        <Search size={14} />
        <input
          ref={searchInputRef}
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search files, symbols, routes"
          aria-label="Search repository"
          aria-controls={query.trim() ? "repository-search-results" : undefined}
          aria-activedescendant={
            hits[activeHit]
              ? `search-hit-${hits[activeHit]?.nodeId}`
              : undefined
          }
          aria-autocomplete="list"
          role="combobox"
          aria-expanded={query.trim().length > 0}
          onKeyDown={(event) => {
            if (hits.length === 0) return;
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActiveHit((index) => (index + 1) % hits.length);
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActiveHit((index) => (index - 1 + hits.length) % hits.length);
            } else if (event.key === "Enter") {
              const hit = hits[activeHit];
              if (!hit) return;
              event.preventDefault();
              onSelectNode(hit.nodeId);
            }
          }}
        />
        <kbd>⌘K</kbd>
      </div>
      <div className="search-kinds" role="group" aria-label="Search filters">
        {SEARCH_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            aria-pressed={kinds.has(kind)}
            onClick={() =>
              setKinds((current) => {
                const next = new Set(current);
                if (next.has(kind)) next.delete(kind);
                else next.add(kind);
                return next;
              })
            }
          >
            {kind.replaceAll("-", " ")}
          </button>
        ))}
      </div>
      {query.trim() && (
        <div
          id="repository-search-results"
          className="search-results"
          role="listbox"
          aria-label="Search results"
        >
          {hits.length === 0 ? (
            <span className="sidebar-empty">No indexed matches</span>
          ) : (
            hits.map((hit, index) => (
              <button
                id={`search-hit-${hit.nodeId}`}
                key={hit.nodeId}
                type="button"
                role="option"
                aria-selected={index === activeHit}
                className={index === activeHit ? "search-hit--active" : ""}
                onClick={() => onSelectNode(hit.nodeId)}
                onMouseEnter={() => setActiveHit(index)}
              >
                <b>{hit.name}</b>
                <small>
                  {hit.kind}
                  {hit.path ? ` · ${hit.path}` : ""}
                </small>
              </button>
            ))
          )}
        </div>
      )}
      <section className="sidebar-block">
        <div className="sidebar-heading">
          <span>EXPLORER</span>
          <b>{graph.statistics.analyzedFiles}</b>
        </div>
        <div
          className="file-tree"
          role="tree"
          aria-label="Repository file tree"
        >
          {tree.map((item) => (
            <TreeItem
              key={item.path}
              item={item}
              depth={0}
              languages={languages}
              onSelectNode={onSelectNode}
            />
          ))}
        </div>
      </section>
      <section className="sidebar-block sidebar-block--compact">
        <div className="sidebar-heading">
          <span>LANGUAGES</span>
        </div>
        <label className="filter-check">
          <input
            type="checkbox"
            checked={languages.has("typescript")}
            onChange={() => onToggleLanguage("typescript")}
          />
          <i className="language-color language-color--ts" /> TypeScript
          <b>
            {
              graph.nodes.filter(
                (node) =>
                  node.kind === "file" && node.language === "typescript",
              ).length
            }
          </b>
        </label>
        <label className="filter-check">
          <input
            type="checkbox"
            checked={languages.has("javascript")}
            onChange={() => onToggleLanguage("javascript")}
          />
          <i className="language-color language-color--js" /> JavaScript
          <b>
            {
              graph.nodes.filter(
                (node) =>
                  node.kind === "file" && node.language === "javascript",
              ).length
            }
          </b>
        </label>
      </section>
      <section className="sidebar-block module-explorer">
        <div className="sidebar-heading">
          <span>MODULES</span>
          <b>{modules.length}</b>
        </div>
        <div className="module-list">
          {modules.map((node) => (
            <button
              type="button"
              key={node.id}
              onClick={() => onSelectNode(node.id)}
              title={node.path}
            >
              <Layers3 size={13} />
              <span>{node.path}</span>
            </button>
          ))}
          {modules.length === 0 && (
            <span className="sidebar-empty">No matching modules</span>
          )}
        </div>
      </section>
    </aside>
  );
}

function TreeItem({
  item,
  depth,
  languages,
  onSelectNode,
}: {
  item: FileTreeNode;
  depth: number;
  languages: ReadonlySet<"javascript" | "typescript">;
  onSelectNode: (id: string) => void;
}) {
  const [open, setOpen] = useState(depth < 1);
  if (item.language && !languages.has(item.language)) return null;
  if (item.kind === "directory") {
    return (
      <div role="treeitem" aria-expanded={open}>
        <button
          className="tree-row"
          type="button"
          style={{ paddingLeft: 8 + depth * 14 }}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          {open ? <FolderOpen size={14} /> : <Folder size={14} />}
          <span>{item.name}</span>
        </button>
        {open && (
          <div role="group">
            {item.children.map((child) => (
              <TreeItem
                key={child.path}
                item={child}
                depth={depth + 1}
                languages={languages}
                onSelectNode={onSelectNode}
              />
            ))}
          </div>
        )}
      </div>
    );
  }
  return (
    <button
      className="tree-row tree-row--file"
      type="button"
      role="treeitem"
      style={{ paddingLeft: 22 + depth * 14 }}
      onClick={() => item.nodeId && onSelectNode(item.nodeId)}
      title={item.path}
    >
      {item.name.endsWith(".json") ? (
        <FileJson2 size={14} />
      ) : item.language ? (
        <FileCode2 size={14} />
      ) : (
        <Box size={14} />
      )}
      <span>{item.name}</span>
    </button>
  );
}
