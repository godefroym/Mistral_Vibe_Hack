export interface KeyPoint {
  id: string;
  text: string;
  checked: boolean;
}

export interface ConversationNode {
  id: string;
  title: string;
  category: "functions" | "techniques" | "reasoning" | "creative" | "development" | "stitched";
  keyPoints: KeyPoint[];
  summary: string;
  textContent: string;
  createdAt: string;
  // Graph properties (dynamic or persisted)
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
  size: number;
  color: string;
}

export interface ConversationLink {
  source: string;
  target: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  referencedNodes?: { id: string; title: string; color: string }[];
  timestamp: Date;
}

export interface GraphData {
  nodes: ConversationNode[];
  links: ConversationLink[];
}
