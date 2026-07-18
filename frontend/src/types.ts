export interface SessionSummary {
  id: string;
  label: string;
  category: string;
  nodeCount: number;
}

export interface Cluster {
  id: string;
  label: string;
  sessionCount: number;
  categories: Record<string, number>;
  sessions: SessionSummary[];
}

export interface GraphLink {
  source: string;
  target: string;
  kind: "related" | "user";
}

export interface GraphData {
  clusters: Cluster[];
  links: GraphLink[];
}

export interface SessionNode {
  id: string;
  label: string;
  type: string;
  category: string;
  relation: string;
  summary: string;
  evidence: string[];
  enabled: boolean;
}

export interface SessionDetail {
  id: string;
  label: string;
  category: string;
  nodes: SessionNode[];
}

export interface Suggestion {
  label: string;
  description: string;
  category: string;
  confidence: number;
  evidenceCount: number;
}

export const CATEGORY_COLORS: Record<string, string> = {
  decision: "#fa500f",
  gotcha: "#e11d48",
  pattern: "#7c3aed",
  architecture: "#2563eb",
  language: "#0f766e",
  framework: "#7c3aed",
  api: "#0ea5e9",
  database: "#059669",
  theme: "#f59e0b",
  color: "#e11d48",
  tool: "#78716c",
  general: "#a8a29e",
};

export function categoryColor(category: string): string {
  return CATEGORY_COLORS[category] || CATEGORY_COLORS.general;
}
