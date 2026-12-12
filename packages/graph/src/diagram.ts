import type { GraphEdge, GraphNode } from "@insiderepo/shared";

export type DiagramMark =
  "impact" | "related-test" | "path" | "added" | "removed" | "changed";

export type DiagramExportInput = {
  title: string;
  nodes: readonly GraphNode[];
  edges: readonly GraphEdge[];
  selectedNodeId?: string;
  marks?: ReadonlyMap<string, DiagramMark>;
  note?: string;
  filters?: Readonly<
    Record<string, string | number | boolean | readonly string[]>
  >;
};

const MARK_COLOR: Record<DiagramMark, string> = {
  impact: "#d97706",
  "related-test": "#0f766e",
  path: "#4f46e5",
  added: "#047857",
  removed: "#b91c1c",
  changed: "#b45309",
};

export function exportMermaid(input: DiagramExportInput): string {
  const ids = new Map(input.nodes.map((node, index) => [node.id, `n${index}`]));
  const lines = [
    "%% Filtered InsideRepo diagram. Static structure only; not a runtime trace.",
    ...(input.note ? [`%% ${input.note.replaceAll("\n", " ")}`] : []),
    "flowchart LR",
  ];
  for (const node of input.nodes) {
    const id = ids.get(node.id);
    if (!id) continue;
    const mark = input.marks?.get(node.id);
    const selected = node.id === input.selectedNodeId ? "selected" : undefined;
    const suffix = [selected, mark].filter(Boolean).join(", ");
    lines.push(
      `  ${id}["${escapeMermaid(node.name)}${node.path ? `\\n${escapeMermaid(node.path)}` : ""}${suffix ? `\\n${suffix}` : ""}"]`,
    );
  }
  for (const edge of input.edges) {
    const source = ids.get(edge.source);
    const target = ids.get(edge.target);
    if (!source || !target) continue;
    const change =
      typeof edge.metadata?.change === "string"
        ? ` ${edge.metadata.change}`
        : "";
    lines.push(
      `  ${source} -->|${escapeMermaid(edge.kind)} · ${edge.confidence}${change}| ${target}`,
    );
  }
  return `${lines.join("\n")}\n`;
}

export function exportSvg(input: DiagramExportInput): string {
  const columns = 4;
  const nodeWidth = 210;
  const nodeHeight = 62;
  const gapX = 56;
  const gapY = 42;
  const marginX = 28;
  const marginY = 64;
  const positions = new Map<string, { x: number; y: number }>();
  input.nodes.forEach((node, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    positions.set(node.id, {
      x: marginX + column * (nodeWidth + gapX),
      y: marginY + row * (nodeHeight + gapY),
    });
  });
  const rows = Math.max(1, Math.ceil(input.nodes.length / columns));
  const width = marginX * 2 + columns * nodeWidth + (columns - 1) * gapX;
  const height =
    marginY + rows * nodeHeight + Math.max(0, rows - 1) * gapY + 36;
  const note = input.note ?? "Filtered static diagram. Not a runtime trace.";
  const edges = input.edges
    .map((edge) => {
      const source = positions.get(edge.source);
      const target = positions.get(edge.target);
      if (!source || !target) return "";
      const x1 = source.x + nodeWidth;
      const y1 = source.y + nodeHeight / 2;
      const x2 = target.x;
      const y2 = target.y + nodeHeight / 2;
      const color =
        edge.confidence === "unresolved"
          ? "#b91c1c"
          : edge.confidence === "inferred"
            ? "#b45309"
            : "#475569";
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="1.4" marker-end="url(#arrow)" />`;
    })
    .join("");
  const nodes = input.nodes
    .map((node) => {
      const position = positions.get(node.id);
      if (!position) return "";
      const mark = input.marks?.get(node.id);
      const selected = node.id === input.selectedNodeId;
      const stroke = selected ? "#4f46e5" : mark ? MARK_COLOR[mark] : "#cbd5e1";
      const label = escapeXml(node.name);
      const path = escapeXml(node.path ?? node.kind);
      const badge = mark ? escapeXml(mark) : selected ? "selected" : "";
      return `<g><rect x="${position.x}" y="${position.y}" width="${nodeWidth}" height="${nodeHeight}" rx="8" fill="#ffffff" stroke="${stroke}" stroke-width="${selected ? 3 : 1.6}" /><text x="${position.x + 12}" y="${position.y + 24}" fill="#0f172a" font-size="13" font-family="ui-sans-serif, sans-serif">${label}</text><text x="${position.x + 12}" y="${position.y + 44}" fill="#475569" font-size="11" font-family="ui-monospace, monospace">${path}</text>${badge ? `<text x="${position.x + nodeWidth - 12}" y="${position.y + 18}" fill="${stroke}" font-size="10" text-anchor="end" font-family="ui-sans-serif, sans-serif">${badge}</text>` : ""}</g>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">\n<title>${escapeXml(input.title)}</title>\n<desc>${escapeXml(note)}</desc>\n<rect width="100%" height="100%" fill="#f8fafc" />\n<defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6 Z" fill="#475569" /></marker></defs>\n<text x="${marginX}" y="28" fill="#0f172a" font-size="16" font-family="ui-sans-serif, sans-serif">${escapeXml(input.title)}</text>\n<text x="${marginX}" y="48" fill="#475569" font-size="11" font-family="ui-sans-serif, sans-serif">${escapeXml(note)}</text>\n${edges}\n${nodes}\n</svg>\n`;
}

export function exportDiagramJson(input: DiagramExportInput): string {
  return `${JSON.stringify(
    {
      schemaVersion: "1.0.0",
      export: "filtered-view",
      title: input.title,
      note:
        input.note ??
        "This export contains the current filtered diagram selection, not an unfiltered repository graph.",
      ...(input.filters ? { filters: input.filters } : {}),
      ...(input.selectedNodeId ? { selectedNodeId: input.selectedNodeId } : {}),
      marks: input.marks ? Object.fromEntries(input.marks) : {},
      nodes: input.nodes,
      edges: input.edges,
    },
    null,
    2,
  )}\n`;
}

// Names and paths come from the analyzed repository, so anything that could
// end a Mermaid label or inject markup is neutralized.
function escapeMermaid(value: string): string {
  return value.replaceAll(/["[\]|{}()#<>`\p{Cc}]/gu, " ");
}

function escapeXml(value: string): string {
  return [...value]
    .filter((character) => isXmlCharacter(character.codePointAt(0) ?? 0))
    .join("")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** XML 1.0 rejects most C0 controls and the U+FFFE/U+FFFF noncharacters. */
function isXmlCharacter(codePoint: number): boolean {
  if (codePoint < 0x20) return [0x09, 0x0a, 0x0d].includes(codePoint);
  return codePoint !== 0xfffe && codePoint !== 0xffff;
}
