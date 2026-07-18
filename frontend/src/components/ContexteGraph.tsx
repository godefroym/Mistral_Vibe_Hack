import { useMemo, useState } from "react";
import { ChevronRight, Loader2, Zap } from "lucide-react";
import {
  Cluster,
  GraphData,
  SessionDetail,
  SessionNode,
  SessionSummary,
  categoryColor,
} from "../types";
import DetailsPanel from "./DetailsPanel";

interface ContexteGraphProps {
  graph: GraphData;
  pulsedNodeIds: string[];
  tokensSaved: number;
}

type Level = "clusters" | "sessions" | "session";

const CX = 500;
const CY = 330;
const VIEW_W = 1000;
const VIEW_H = 660;

function radial(i: number, n: number, radius: number): { x: number; y: number } {
  const theta = -Math.PI / 2 + (i / Math.max(n, 1)) * 2 * Math.PI;
  return { x: CX + radius * Math.cos(theta), y: CY + radius * Math.sin(theta) };
}

function short(label: string, max = 22): string {
  return label.length > max ? label.slice(0, max - 1) + "…" : label;
}

function dominantCategory(cluster: Cluster): string {
  const entries = Object.entries(cluster.categories);
  entries.sort((a, b) => b[1] - a[1]);
  return entries.length ? entries[0][0] : "general";
}

export default function ContexteGraph({
  graph,
  pulsedNodeIds,
  tokensSaved,
}: ContexteGraphProps) {
  const [level, setLevel] = useState<Level>("clusters");
  const [cluster, setCluster] = useState<Cluster | null>(null);
  const [session, setSession] = useState<SessionDetail | null>(null);
  const [selectedNode, setSelectedNode] = useState<SessionNode | null>(null);
  const [loading, setLoading] = useState(false);

  const openCluster = (c: Cluster) => {
    setCluster(c);
    setSession(null);
    setSelectedNode(null);
    setLevel("sessions");
  };

  const openSession = async (s: SessionSummary) => {
    setLoading(true);
    setSelectedNode(null);
    try {
      const res = await fetch(`/api/session/${encodeURIComponent(s.id)}`);
      const data = await res.json();
      setSession(data);
      setLevel("session");
    } catch {
      setSession(null);
    } finally {
      setLoading(false);
    }
  };

  const goClusters = () => {
    setLevel("clusters");
    setCluster(null);
    setSession(null);
    setSelectedNode(null);
  };
  const goSessions = () => {
    setLevel("sessions");
    setSession(null);
    setSelectedNode(null);
  };

  const sortedSessions = useMemo(() => {
    if (!cluster) return [];
    return [...cluster.sessions].sort((a, b) =>
      a.category === b.category ? a.label.localeCompare(b.label) : a.category.localeCompare(b.category)
    );
  }, [cluster]);

  const hubLabel =
    level === "clusters" ? "Sessions" : level === "sessions" ? short(cluster?.label || "", 16) : short(session?.label || "", 16);

  return (
    <div className="flex-1 h-full flex flex-col min-w-0">
      <header className="px-6 py-4 flex items-center justify-between border-b border-line">
        <div className="flex items-center gap-1.5 text-[14px]">
          <button
            onClick={goClusters}
            className={level === "clusters" ? "font-semibold" : "text-muted hover:text-ink"}
          >
            Contexte
          </button>
          {cluster && (
            <>
              <ChevronRight className="w-4 h-4 text-muted" />
              <button
                onClick={goSessions}
                className={level === "sessions" ? "font-semibold" : "text-muted hover:text-ink"}
              >
                {short(cluster.label, 28)}
              </button>
            </>
          )}
          {session && level === "session" && (
            <>
              <ChevronRight className="w-4 h-4 text-muted" />
              <span className="font-semibold">{short(session.label, 24)}</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          {pulsedNodeIds.length > 0 && (
            <span className="flex items-center gap-1.5 text-[12px] font-semibold px-2.5 py-1 rounded-full bg-mistral-orange/15 text-mistral-orange">
              <Zap className="w-3.5 h-3.5" />
              {pulsedNodeIds.length} mémoire(s) rappelée(s)
            </span>
          )}
          <span className="text-[12px] px-2.5 py-1 rounded-full bg-hover">
            <span className="font-bold text-mistral-orange">{tokensSaved.toLocaleString()}</span>
            <span className="text-muted ml-1.5">tokens de contexte économisés</span>
          </span>
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        <div className="flex-1 relative min-w-0">
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center z-10">
              <Loader2 className="w-6 h-6 text-mistral-orange animate-spin" />
            </div>
          )}
          <svg
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            className="w-full h-full"
            preserveAspectRatio="xMidYMid meet"
          >
            {level === "clusters" &&
              renderRing(
                graph.clusters.map((c, i) => {
                  const pos = radial(i, graph.clusters.length, 250);
                  return {
                    key: c.id,
                    pos,
                    r: Math.min(52, 26 + c.sessionCount * 2),
                    color: categoryColor(dominantCategory(c)),
                    label: short(c.label, 20),
                    sub: `${c.sessionCount} sessions`,
                    onClick: () => openCluster(c),
                  };
                }),
                hubLabel
              )}

            {level === "sessions" &&
              renderRing(
                sortedSessions.map((s, i) => {
                  const pos = radial(i, sortedSessions.length, 235);
                  return {
                    key: s.id,
                    pos,
                    r: Math.min(34, 16 + s.nodeCount * 1.6),
                    color: categoryColor(s.category),
                    label: short(s.label, 18),
                    sub: s.category,
                    onClick: () => openSession(s),
                  };
                }),
                hubLabel
              )}

            {level === "session" &&
              session &&
              renderRing(
                session.nodes.map((n, i) => {
                  const pos = radial(i, session.nodes.length, 230);
                  return {
                    key: n.id,
                    pos,
                    r: 24,
                    color: categoryColor(n.category),
                    label: short(n.label, 16),
                    sub: n.relation,
                    pulse: pulsedNodeIds.includes(n.id),
                    active: selectedNode?.id === n.id,
                    onClick: () => setSelectedNode(n),
                  };
                }),
                hubLabel
              )}
          </svg>

          <Legend />
        </div>

        {level === "session" && <DetailsPanel node={selectedNode} onClose={() => setSelectedNode(null)} />}
      </div>
    </div>
  );
}

interface Bubble {
  key: string;
  pos: { x: number; y: number };
  r: number;
  color: string;
  label: string;
  sub: string;
  pulse?: boolean;
  active?: boolean;
  onClick: () => void;
}

function renderRing(bubbles: Bubble[], hubLabel: string) {
  return (
    <>
      {bubbles.map((b) => (
        <line
          key={`l-${b.key}`}
          x1={CX}
          y1={CY}
          x2={b.pos.x}
          y2={b.pos.y}
          stroke="#e0dcd2"
          strokeWidth={1}
        />
      ))}
      <g>
        <circle cx={CX} cy={CY} r={46} fill="#2a2a28" />
        <text
          x={CX}
          y={CY}
          textAnchor="middle"
          dominantBaseline="central"
          fill="#faf9f5"
          fontSize={13}
          fontWeight={600}
        >
          {hubLabel}
        </text>
      </g>
      {bubbles.map((b) => (
        <g
          key={b.key}
          className="cursor-pointer"
          style={{ transformOrigin: `${b.pos.x}px ${b.pos.y}px` }}
          onClick={b.onClick}
        >
          <circle
            cx={b.pos.x}
            cy={b.pos.y}
            r={b.r}
            fill={b.color}
            fillOpacity={b.active ? 1 : 0.9}
            stroke={b.active ? "#1a1a19" : "#ffffff"}
            strokeWidth={b.active ? 3 : 2}
            className={b.pulse ? "node-pulse" : undefined}
          />
          <text
            x={b.pos.x}
            y={b.pos.y + b.r + 15}
            textAnchor="middle"
            fill="#1a1a19"
            fontSize={12}
            fontWeight={500}
          >
            {b.label}
          </text>
          <text
            x={b.pos.x}
            y={b.pos.y + b.r + 30}
            textAnchor="middle"
            fill="#78756e"
            fontSize={10.5}
          >
            {b.sub}
          </text>
        </g>
      ))}
    </>
  );
}

const LEGEND = [
  ["language", "Langage"],
  ["framework", "Framework"],
  ["api", "API"],
  ["database", "Base de données"],
  ["architecture", "Architecture"],
  ["theme", "Thème"],
];

function Legend() {
  return (
    <div className="absolute bottom-4 left-4 flex flex-wrap gap-x-4 gap-y-1.5 max-w-md">
      {LEGEND.map(([cat, label]) => (
        <span key={cat} className="flex items-center gap-1.5 text-[11px] text-muted">
          <span className="w-2.5 h-2.5 rounded-full" style={{ background: categoryColor(cat) }} />
          {label}
        </span>
      ))}
    </div>
  );
}
