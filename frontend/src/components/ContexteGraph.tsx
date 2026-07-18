import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Loader2, Zap, ZoomIn, ZoomOut, RefreshCw, Link2 } from "lucide-react";
import {
  Cluster,
  GraphData,
  SessionDetail,
  SessionNode,
  SessionSummary,
  categoryColor,
} from "../types";
import DetailsPanel from "./DetailsPanel";
import PixelCat, { poseForCategory } from "./PixelCat";

interface ContexteGraphProps {
  graph: GraphData;
  pulsedNodeIds: string[];
  tokensSaved: number;
  highlight?: string | null;
  onGraphChanged: () => void;
}

type Level = "clusters" | "sessions" | "session";

interface SimItem {
  id: string;
  label: string;
  category: string;
  color: string;
  size: number;
  sub: string;
  kind: "cluster" | "session" | "node";
  cluster?: Cluster;
  sessionSummary?: SessionSummary;
  node?: SessionNode;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

function dominantCategory(cluster: Cluster): string {
  const entries = Object.entries(cluster.categories);
  entries.sort((a, b) => b[1] - a[1]);
  return entries.length ? entries[0][0] : "general";
}

function short(label: string, max = 22): string {
  return label.length > max ? label.slice(0, max - 1) + "…" : label;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export default function ContexteGraph({
  graph,
  pulsedNodeIds,
  tokensSaved,
  highlight,
  onGraphChanged,
}: ContexteGraphProps) {
  const [level, setLevel] = useState<Level>("clusters");
  const [cluster, setCluster] = useState<Cluster | null>(null);
  const [session, setSession] = useState<SessionDetail | null>(null);
  const [selectedNode, setSelectedNode] = useState<SessionNode | null>(null);
  const [loading, setLoading] = useState(false);
  const [linkMode, setLinkMode] = useState(false);
  const [linkSource, setLinkSource] = useState<string | null>(null);
  const [sleepAnim, setSleepAnim] = useState<{ id: string; kind: "sleep" | "wake" } | null>(
    null
  );

  const [sim, setSim] = useState<SimItem[]>([]);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStart = useRef({ x: 0, y: 0 });
  const [dragged, setDragged] = useState<string | null>(null);
  const dragOffset = useRef({ x: 0, y: 0 });

  const containerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);

  const levelKey = `${level}:${cluster?.id ?? ""}:${session?.id ?? ""}`;

  const descriptors = useMemo<Omit<SimItem, "x" | "y" | "vx" | "vy">[]>(() => {
    if (level === "clusters") {
      return graph.clusters.map((c) => ({
        id: c.id,
        label: short(c.label, 20),
        category: dominantCategory(c),
        color: categoryColor(dominantCategory(c)),
        size: clamp(16 + c.sessionCount * 1.6, 22, 40),
        sub: `${c.sessionCount} sessions`,
        kind: "cluster" as const,
        cluster: c,
      }));
    }
    if (level === "sessions" && cluster) {
      return [...cluster.sessions]
        .sort((a, b) =>
          a.category === b.category ? a.label.localeCompare(b.label) : a.category.localeCompare(b.category)
        )
        .map((s) => ({
          id: s.id,
          label: short(s.label, 18),
          category: s.category,
          color: categoryColor(s.category),
          size: clamp(12 + s.nodeCount * 1.6, 16, 32),
          sub: s.category,
          kind: "session" as const,
          sessionSummary: s,
        }));
    }
    if (level === "session" && session) {
      return session.nodes.map((n) => ({
        id: n.id,
        label: short(n.label, 16),
        category: n.category,
        color: n.enabled ? categoryColor(n.category) : "#b9b4a8",
        size: 18,
        sub: n.enabled ? n.relation : "sleeping",
        kind: "node" as const,
        node: n,
      }));
    }
    return [];
  }, [level, cluster, session, graph]);

  useEffect(() => {
    const w = containerRef.current?.clientWidth || 900;
    const h = containerRef.current?.clientHeight || 640;
    setSim(
      descriptors.map((d, i) => {
        const angle = (i / Math.max(descriptors.length, 1)) * Math.PI * 2;
        const radius = 150 + Math.random() * 90;
        return {
          ...d,
          x: w / 2 + Math.cos(angle) * radius,
          y: h / 2 + Math.sin(angle) * radius,
          vx: 0,
          vy: 0,
        };
      })
    );
    setPan({ x: 0, y: 0 });
    setZoom(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelKey]);

  // Refresh node data (sleep state, colours, labels) in place, keeping the
  // simulated positions: the level did not change, only the underlying facts.
  useEffect(() => {
    setSim((cur) =>
      cur.map((item) => {
        const fresh = descriptors.find((d) => d.id === item.id);
        return fresh ? { ...item, ...fresh } : item;
      })
    );
  }, [descriptors]);

  useEffect(() => {
    const tick = () => {
      setSim((cur) => {
        if (cur.length === 0) return cur;
        const w = containerRef.current?.clientWidth || 900;
        const h = containerRef.current?.clientHeight || 640;
        const cx = w / 2;
        const cy = h / 2;
        const next = cur.map((n) => ({ ...n }));
        for (let i = 0; i < next.length; i++) {
          const a = next[i];
          if (a.id === dragged) continue;
          for (let j = i + 1; j < next.length; j++) {
            const b = next[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const distSq = dx * dx + dy * dy || 1;
            const dist = Math.sqrt(distSq);
            const minDist = (a.size + b.size) * 2.6;
            const force = dist < minDist ? (minDist - dist) * 0.08 : 140 / distSq;
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            a.vx -= fx;
            a.vy -= fy;
            if (b.id !== dragged) {
              b.vx += fx;
              b.vy += fy;
            }
          }
        }
        for (const n of next) {
          if (n.id === dragged) continue;
          // spring toward an orbit around the hub
          const dx = cx - n.x;
          const dy = cy - n.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const orbit = 210;
          const pull = (dist - orbit) * 0.012;
          n.vx += (dx / dist) * pull;
          n.vy += (dy / dist) * pull;
          n.vx *= 0.84;
          n.vy *= 0.84;
          n.x += n.vx;
          n.y += n.vy;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [dragged]);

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
      setSession(await res.json());
      setLevel("session");
    } catch {
      setSession(null);
    } finally {
      setLoading(false);
    }
  };
  // Jump straight to the memory the user clicked in the chat.
  const focusRef = useRef<string | null>(null);
  useEffect(() => {
    if (!highlight || focusRef.current === highlight) return;
    focusRef.current = highlight;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/locate?label=${encodeURIComponent(highlight)}`);
        const at = await res.json();
        if (cancelled || !at.sessionId) return;
        const owning = graph.clusters.find((c) =>
          c.sessions.some((s) => s.id === at.sessionId)
        );
        if (owning) setCluster(owning);
        const detail = await (
          await fetch(`/api/session/${encodeURIComponent(at.sessionId)}`)
        ).json();
        if (cancelled) return;
        setSession(detail);
        setLevel("session");
        const target = (detail.nodes || []).find(
          (n: SessionNode) => n.id === at.nodeId || n.label === highlight
        );
        if (target) setSelectedNode(target);
      } catch {
        /* stay where we are */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [highlight, graph.clusters]);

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

  const onItemClick = async (item: SimItem) => {
    if (linkMode && level === "clusters") {
      if (!linkSource) {
        setLinkSource(item.id);
      } else if (linkSource !== item.id) {
        try {
          await fetch("/api/link", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ source: linkSource, target: item.id }),
          });
        } catch {
          /* fail-safe */
        }
        setLinkSource(null);
        setLinkMode(false);
        onGraphChanged();
      }
      return;
    }
    if (item.kind === "cluster" && item.cluster) openCluster(item.cluster);
    else if (item.kind === "session" && item.sessionSummary) openSession(item.sessionSummary);
    else if (item.kind === "node" && item.node) setSelectedNode(item.node);
  };

  const onBgDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if ((e.target as SVGElement).tagName === "svg") {
      setIsPanning(true);
      panStart.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
    }
  };
  const onBgMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (isPanning) {
      setPan({ x: e.clientX - panStart.current.x, y: e.clientY - panStart.current.y });
    } else if (dragged) {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const gx = (e.clientX - rect.left - pan.x) / zoom;
      const gy = (e.clientY - rect.top - pan.y) / zoom;
      setSim((cur) =>
        cur.map((n) => (n.id === dragged ? { ...n, x: gx - dragOffset.current.x, y: gy - dragOffset.current.y, vx: 0, vy: 0 } : n))
      );
    }
  };
  const onBgUp = () => {
    setIsPanning(false);
    setDragged(null);
  };
  const onItemDown = (e: React.MouseEvent, item: SimItem) => {
    e.stopPropagation();
    dragOffset.current = { x: 0, y: 0 };
    setDragged(item.id);
  };

  const w = containerRef.current?.clientWidth || 900;
  const h = containerRef.current?.clientHeight || 640;
  const hubLabel =
    level === "clusters" ? "Sessions" : level === "sessions" ? short(cluster?.label || "", 14) : short(session?.label || "", 14);

  return (
    <div className="flex-1 h-full flex flex-col min-w-0">
      <header className="px-6 py-4 flex items-center justify-between border-b border-line">
        <div className="flex items-center gap-1.5 text-[14px]">
          <button onClick={goClusters} className={level === "clusters" ? "font-semibold" : "text-muted hover:text-ink"}>
            Contexte
          </button>
          {cluster && (
            <>
              <ChevronRight className="w-4 h-4 text-muted" />
              <button onClick={goSessions} className={level === "sessions" ? "font-semibold" : "text-muted hover:text-ink"}>
                {short(cluster.label, 26)}
              </button>
            </>
          )}
          {session && level === "session" && (
            <>
              <ChevronRight className="w-4 h-4 text-muted" />
              <span className="font-semibold">{short(session.label, 22)}</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          {pulsedNodeIds.length > 0 && (
            <span className="flex items-center gap-1.5 text-[12px] font-semibold px-2.5 py-1 rounded-full bg-mistral-orange/15 text-mistral-orange">
              <Zap className="w-3.5 h-3.5" />
              {pulsedNodeIds.length} memories recalled
            </span>
          )}
          <span className="text-[12px] px-2.5 py-1 rounded-full bg-hover">
            <span className="font-bold text-mistral-orange">{tokensSaved.toLocaleString()}</span>
            <span className="text-muted ml-1.5">context tokens saved</span>
          </span>
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        <div
          ref={containerRef}
          className="flex-1 relative min-w-0 overflow-hidden cursor-grab active:cursor-grabbing"
          style={{
            background:
              "radial-gradient(circle at 30% 25%, rgba(250,80,15,0.06), transparent 42%), radial-gradient(circle at 75% 78%, rgba(255,210,30,0.07), transparent 45%), #faf9f5",
          }}
        >
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center z-10">
              <Loader2 className="w-6 h-6 text-mistral-orange animate-spin" />
            </div>
          )}

          <div className="absolute top-3 right-3 z-10 flex flex-col gap-1">
            <button onClick={() => setZoom((z) => clamp(z * 1.2, 0.4, 3))} className="p-1.5 rounded-lg bg-paper border border-line hover:bg-hover">
              <ZoomIn className="w-4 h-4" />
            </button>
            <button onClick={() => setZoom((z) => clamp(z * 0.83, 0.4, 3))} className="p-1.5 rounded-lg bg-paper border border-line hover:bg-hover">
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className="p-1.5 rounded-lg bg-paper border border-line hover:bg-hover"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            {level === "clusters" && (
              <button
                onClick={() => {
                  setLinkMode((m) => !m);
                  setLinkSource(null);
                }}
                title="Link two clusters"
                className={`p-1.5 rounded-lg border ${
                  linkMode
                    ? "bg-mistral-orange text-white border-mistral-orange"
                    : "bg-paper border-line hover:bg-hover"
                }`}
              >
                <Link2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {linkMode && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 px-3 py-1.5 rounded-full bg-mistral-orange text-white text-[12px] font-medium shadow">
              {linkSource ? "Click the second cluster to link" : "Click a first cluster"}
            </div>
          )}

          {highlight && !linkMode && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 px-3 py-1.5 rounded-full bg-paper border border-mistral-orange text-[12px] shadow animate-fade-in">
              Jumped to <span className="font-semibold">{highlight}</span>
            </div>
          )}

          <svg
            className="w-full h-full"
            onMouseDown={onBgDown}
            onMouseMove={onBgMove}
            onMouseUp={onBgUp}
            onMouseLeave={onBgUp}
          >
            <defs>
              <filter id="cat-glow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="5" result="b" />
                <feComposite in="SourceGraphic" in2="b" operator="over" />
              </filter>
              <style>{`
                @keyframes spin-slow { from { transform: rotate(0); } to { transform: rotate(360deg); } }
                .spin-slow { animation: spin-slow 14s linear infinite; transform-origin: center; }
                @keyframes float-bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
                .float-bob { animation: float-bob 3s ease-in-out infinite; }
              `}</style>
            </defs>

            <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
              {sim.map((item) => (
                <line
                  key={`l-${item.id}`}
                  x1={w / 2}
                  y1={h / 2}
                  x2={item.x}
                  y2={item.y}
                  stroke="#e2ded4"
                  strokeWidth={1}
                  opacity={0.45}
                />
              ))}

              {/* cross-cluster links (related tech + user-created) */}
              {level === "clusters" &&
                graph.links.map((link, i) => {
                  const a = sim.find((n) => n.id === link.source);
                  const b = sim.find((n) => n.id === link.target);
                  if (!a || !b) return null;
                  return (
                    <line
                      key={`link-${i}`}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={link.kind === "user" ? "#fa500f" : "#8c8578"}
                      strokeWidth={link.kind === "user" ? 2 : 1}
                      strokeDasharray={link.kind === "user" ? "none" : "4 6"}
                      opacity={link.kind === "user" ? 0.55 : 0.22}
                    />
                  );
                })}

              {/* hub */}
              <g transform={`translate(${w / 2}, ${h / 2})`}>
                <circle r={40} fill="#ffffff" stroke="#e7e4dc" strokeWidth={2} />
                <PixelCat pose="sitting" color="#3b3a37" size={20} />
                <text y={58} textAnchor="middle" fill="#1a1a19" fontSize={13} fontWeight={600}>
                  {hubLabel}
                </text>
              </g>

              {sim.map((item) => {
                const pulsed = item.kind === "node" && pulsedNodeIds.includes(item.id);
                const active = selectedNode?.id === item.id;
                const asleep = item.kind === "node" && item.node?.enabled === false;
                const spotlighted = Boolean(
                  highlight && item.node?.label === highlight
                );
                const animating = sleepAnim?.id === item.id ? sleepAnim.kind : null;
                return (
                  <g
                    key={item.id}
                    transform={`translate(${item.x}, ${item.y})`}
                    className="cursor-pointer group"
                    onMouseDown={(e) => onItemDown(e, item)}
                    onClick={() => onItemClick(item)}
                  >
                    <circle
                      r={item.size * 1.15}
                      fill={item.color}
                      opacity={asleep ? 0.06 : active || pulsed ? 0.35 : 0.14}
                      filter="url(#cat-glow)"
                      className="pointer-events-none transition-opacity group-hover:opacity-30"
                    />
                    {(active || pulsed || spotlighted || linkSource === item.id) && (
                      <circle
                        r={item.size + 12}
                        fill="none"
                        stroke={
                          pulsed || spotlighted || linkSource === item.id
                            ? "#fa500f"
                            : item.color
                        }
                        strokeWidth={1.5}
                        strokeDasharray="4 6"
                        opacity={0.75}
                      >
                        <animateTransform
                          attributeName="transform"
                          type="rotate"
                          from="0 0 0"
                          to="360 0 0"
                          dur="12s"
                          repeatCount="indefinite"
                        />
                      </circle>
                    )}
                    <g
                      className={`cat-body ${
                        animating === "sleep"
                          ? "cat-fall-asleep"
                          : animating === "wake"
                            ? "cat-wake-up"
                            : pulsed || spotlighted
                              ? "node-pulse"
                              : asleep
                                ? ""
                                : "float-bob"
                      }`}
                    >
                      <PixelCat
                        pose={asleep ? "sleeping" : poseForCategory(item.category)}
                        color={item.color}
                        size={item.size}
                      />
                    </g>
                    {asleep && (
                      <g className={`pointer-events-none ${animating === "sleep" ? "z-appear" : ""}`}>
                        <text
                          x={item.size * 0.8}
                          y={-item.size * 0.7}
                          fill="#78756e"
                          fontSize={9}
                          fontWeight={700}
                          className="sleep-z-1"
                        >
                          z
                        </text>
                        <text
                          x={item.size * 1.15}
                          y={-item.size * 1.1}
                          fill="#a8a29e"
                          fontSize={11}
                          fontWeight={700}
                          className="sleep-z-2"
                        >
                          Z
                        </text>
                      </g>
                    )}
                    <text y={item.size + 18} textAnchor="middle" fill={active ? "#1a1a19" : "#1a1a19"} fontSize={12} fontWeight={active ? 700 : 500}>
                      {item.label}
                    </text>
                    <text y={item.size + 32} textAnchor="middle" fill="#78756e" fontSize={10.5}>
                      {item.sub}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>

          <Legend />
        </div>

        {level === "session" && (
          <DetailsPanel
            node={selectedNode}
            onClose={() => setSelectedNode(null)}
            onToggleEnabled={async (node) => {
              const next = !node.enabled;
              try {
                await fetch(`/api/node/${encodeURIComponent(node.id)}/toggle`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ enabled: next }),
                });
              } catch {
                return;
              }
              setSleepAnim({ id: node.id, kind: next ? "wake" : "sleep" });
              setTimeout(() => setSleepAnim(null), 1200);
              setSelectedNode({ ...node, enabled: next });
              setSession((s) =>
                s
                  ? {
                      ...s,
                      nodes: s.nodes.map((n) =>
                        n.id === node.id ? { ...n, enabled: next } : n
                      ),
                    }
                  : s
              );
              onGraphChanged();
            }}
          />
        )}
      </div>
    </div>
  );
}

const LEGEND: [string, string][] = [
  ["decision", "Decision"],
  ["gotcha", "Gotcha"],
  ["pattern", "Pattern"],
  ["architecture", "Architecture"],
  ["framework", "Framework"],
  ["database", "Database"],
];

function Legend() {
  return (
    <div className="absolute bottom-4 left-4 flex flex-wrap gap-x-4 gap-y-1.5 max-w-md pointer-events-none">
      {LEGEND.map(([cat, label]) => (
        <span key={cat} className="flex items-center gap-1.5 text-[11px] text-muted">
          <span className="w-2.5 h-2.5 rounded-full" style={{ background: categoryColor(cat) }} />
          {label}
        </span>
      ))}
    </div>
  );
}
