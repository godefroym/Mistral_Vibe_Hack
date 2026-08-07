export type NodeType = "Fact" | "Convention" | "Decision" | "Preference" | "Gotcha";

export type ClusterId = "git" | "py" | "arch";

export type GraphNodeDatum = {
  readonly id: string;
  readonly label: string;
  readonly type: NodeType;
  readonly cluster: ClusterId;
  // Design-space coordinates in [-1, 1] (0,0 = frame center)
  readonly x: number;
  readonly y: number;
  // Dot radius in px at scale 1
  readonly size: number;
  // Rendered as a pixel kitten instead of a dot
  readonly cat?: boolean;
  readonly pose?: "sitting" | "sleeping" | "playing";
};

export type GraphEdgeDatum = {
  readonly from: string;
  readonly to: string;
};

export type ClusterDatum = {
  readonly id: ClusterId;
  readonly name: string;
  // Label anchor in design space
  readonly labelX: number;
  readonly labelY: number;
};

export const CLUSTERS: readonly ClusterDatum[] = [
  { id: "git", name: "Git & CI", labelX: -0.72, labelY: -0.82 },
  { id: "py", name: "Python tooling", labelX: 0.74, labelY: -0.82 },
  { id: "arch", name: "Architecture", labelX: 0.0, labelY: 0.86 },
];

export const NODES: readonly GraphNodeDatum[] = [
  // Git & CI
  { id: "g1", label: "no force-push", type: "Convention", cluster: "git", x: -0.78, y: -0.46, size: 17 },
  { id: "g2", label: "pin actions to SHA", type: "Gotcha", cluster: "git", x: -0.4, y: -0.54, size: 13 },
  { id: "g3", label: "v-prefixed tags", type: "Convention", cluster: "git", x: -0.66, y: -0.14, size: 14, cat: true, pose: "playing" },
  { id: "g4", label: "CI runs Linux-only", type: "Fact", cluster: "git", x: -0.34, y: -0.24, size: 15, cat: true, pose: "sitting" },
  { id: "g5", label: "plain git push", type: "Preference", cluster: "git", x: -0.58, y: -0.68, size: 12 },
  // Python tooling
  { id: "p1", label: "uv run pytest", type: "Convention", cluster: "py", x: 0.44, y: -0.42, size: 19 },
  { id: "p2", label: "ruff + pyright", type: "Convention", cluster: "py", x: 0.78, y: -0.36, size: 15, cat: true, pose: "sleeping" },
  { id: "p3", label: "Python 3.12+", type: "Fact", cluster: "py", x: 0.72, y: -0.02, size: 12 },
  { id: "p4", label: "never bare pip", type: "Preference", cluster: "py", x: 0.4, y: -0.06, size: 15, cat: true, pose: "sitting" },
  { id: "p5", label: "match over elif", type: "Preference", cluster: "py", x: 0.6, y: -0.66, size: 12 },
  // Architecture
  { id: "a1", label: "event-driven loop", type: "Decision", cluster: "arch", x: -0.2, y: 0.4, size: 17 },
  { id: "a2", label: "typed tools", type: "Decision", cluster: "arch", x: 0.2, y: 0.34, size: 15 },
  { id: "a3", label: "TUI shares loop", type: "Gotcha", cluster: "arch", x: 0.0, y: 0.64, size: 15, cat: true, pose: "playing" },
  { id: "a4", label: "hexagonal ports", type: "Convention", cluster: "arch", x: -0.36, y: 0.66, size: 12, cat: true, pose: "sleeping" },
  { id: "a5", label: "layered config", type: "Decision", cluster: "arch", x: 0.36, y: 0.64, size: 12 },
];

export const EDGES: readonly GraphEdgeDatum[] = [
  { from: "g1", to: "g2" },
  { from: "g1", to: "g3" },
  { from: "g2", to: "g4" },
  { from: "g3", to: "g4" },
  { from: "g1", to: "g5" },
  { from: "p1", to: "p2" },
  { from: "p1", to: "p4" },
  { from: "p2", to: "p3" },
  { from: "p1", to: "p5" },
  { from: "p4", to: "p3" },
  { from: "a1", to: "a2" },
  { from: "a1", to: "a3" },
  { from: "a2", to: "a5" },
  { from: "a3", to: "a4" },
  { from: "a1", to: "a4" },
  // Cross-cluster bridges
  { from: "g4", to: "p1" },
  { from: "a2", to: "p1" },
];

// The node lit up during the live recall scene
export const RECALL_NODE_ID = "p1";

export const nodeById = (id: string): GraphNodeDatum => {
  const node = NODES.find((n) => n.id === id);
  if (!node) {
    throw new Error(`Unknown graph node: ${id}`);
  }
  return node;
};

export const NODE_TYPE_COLORS: Record<NodeType, string> = {
  Fact: "#FF8205",
  Convention: "#FF8205",
  Decision: "#FA500F",
  Preference: "#FFA04D",
  Gotcha: "#FF6A3D",
};

// Maps design-space coords to pixels, spreading across the actual frame shape
export const toPx = (
  x: number,
  y: number,
  width: number,
  height: number,
  scale = 1,
): { px: number; py: number } => ({
  px: width / 2 + x * width * 0.4 * scale,
  py: height / 2 + y * height * 0.42 * scale,
});
