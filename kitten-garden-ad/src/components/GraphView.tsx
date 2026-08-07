import {
  AbsoluteFill,
  Interactive,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {
  CLUSTERS,
  EDGES,
  NODES,
  NODE_TYPE_COLORS,
  nodeById,
  toPx,
  type ClusterId,
} from "../data/graph";
import { GraphEdge } from "./GraphEdge";
import { PixelCat } from "./PixelCat";
import { COLORS, easeOut, easeOvershoot } from "../theme";

const nodeColor = (typeColor: string, accentColor: string): string =>
  typeColor === COLORS.orange ? accentColor : typeColor;

export type GraphViewProps = {
  accentColor: string;
  // "geometry" = nodes + edges (put inside the glow canvas),
  // "overlay" = crisp cluster labels + recalled-node chip (outside the canvas)
  layer?: "geometry" | "overlay";
  // Frame at which nodes start popping in; -1 renders the graph fully built
  buildStart?: number;
  baseOpacity?: number;
  highlight?: { nodeId: string; start: number };
  // "Toggleable" beat: one cluster dims out and back
  toggle?: { cluster: ClusterId; start: number };
  showClusterLabels?: boolean;
  clusterLabelStart?: number;
};

export const GraphView: React.FC<GraphViewProps> = ({
  accentColor,
  layer = "geometry",
  buildStart = -1,
  baseOpacity = 1,
  highlight,
  toggle,
  showClusterLabels = false,
  clusterLabelStart = 0,
}) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const building = buildStart >= 0;
  const popDuration = Math.round(fps * 0.47);

  const clusterFade = (cluster: ClusterId): number => {
    if (!toggle || toggle.cluster !== cluster) {
      return 1;
    }
    const t = toggle.start;
    return interpolate(
      frame,
      [t, t + Math.round(fps / 3), t + fps, t + Math.round(fps * 1.3)],
      [1, 0.15, 0.15, 1],
      { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
    );
  };

  const nodeAppear = (index: number): number => {
    if (!building) {
      return 1;
    }
    return interpolate(
      frame,
      [buildStart + index * 5, buildStart + index * 5 + popDuration],
      [0, 1],
      { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
    );
  };

  const floatOffset = (index: number): number => {
    const period = fps * (4.5 + (index % 4) * 0.7);
    return Math.sin((frame / period) * Math.PI * 2 + index * 1.7) * 4;
  };

  const highlightNode = highlight ? nodeById(highlight.nodeId) : null;

  return (
    <AbsoluteFill
      style={{
        opacity: baseOpacity,
        // Slow global drift of the whole galaxy (micro-movement)
        translate: `${Math.sin((frame / (fps * 6)) * Math.PI * 2) * 3}px ${
          Math.cos((frame / (fps * 7)) * Math.PI * 2) * 2
        }px`,
      }}
    >
      {layer === "geometry" ? (
        <>
          <svg
            width={width}
            height={height}
            style={{ position: "absolute", inset: 0 }}
          >
            {EDGES.map((edge, i) => {
              const a = nodeById(edge.from);
              const b = nodeById(edge.to);
              const pa = toPx(a.x, a.y, width, height);
              const pb = toPx(b.x, b.y, width, height);
              const dim = Math.min(clusterFade(a.cluster), clusterFade(b.cluster));
              return (
                <g key={`${edge.from}-${edge.to}`} opacity={dim}>
                  <GraphEdge
                    x1={pa.px}
                    y1={pa.py}
                    x2={pb.px}
                    y2={pb.py}
                    color={accentColor}
                    drawStart={building ? buildStart + 40 + i * 5 : -100}
                    drawDuration={Math.round(fps * 0.66)}
                    opacity={0.45}
                  />
                </g>
              );
            })}
          </svg>

          {NODES.map((node, i) => {
            const { px, py } = toPx(node.x, node.y, width, height);
            const color = nodeColor(NODE_TYPE_COLORS[node.type], accentColor);
            const isHighlit = highlightNode?.id === node.id;
            const highlightScale =
              isHighlit && highlight
                ? interpolate(
                    frame,
                    [highlight.start, highlight.start + Math.round(fps * 0.6)],
                    [1, 1.65],
                    {
                      extrapolateLeft: "clamp",
                      extrapolateRight: "clamp",
                      // Second (and last) allowed overshoot: the recalled node pops
                      easing: easeOvershoot,
                    },
                  )
                : 1;
            const diameter = node.size * 2;
            const catSize = 62;
            const box = node.cat ? catSize : diameter;
            return (
              <div
                key={node.id}
                style={{
                  position: "absolute",
                  left: px - box / 2,
                  top: py - box / 2,
                  width: box,
                  height: box,
                  opacity: nodeAppear(i) * clusterFade(node.cluster),
                  scale: String(nodeAppear(i) * highlightScale),
                  translate: `0px ${floatOffset(i)}px`,
                }}
              >
                {node.cat ? (
                  <PixelCat size={catSize} color={color} pose={node.pose} />
                ) : (
                  <div
                    style={{
                      width: diameter,
                      height: diameter,
                      borderRadius: "50%",
                      background: `radial-gradient(circle at 38% 32%, ${COLORS.orangeLight}, ${color} 70%)`,
                    }}
                  />
                )}
              </div>
            );
          })}
        </>
      ) : null}

      {layer === "overlay" && highlight && highlightNode ? (
        <Interactive.Div
          name="Recalled node chip"
          style={{
            position: "absolute",
            left: toPx(highlightNode.x, highlightNode.y, width, height).px + 40,
            top: toPx(highlightNode.x, highlightNode.y, width, height).py - 78,
            padding: "10px 20px",
            borderRadius: 12,
            border: `1.5px solid ${accentColor}`,
            backgroundColor: COLORS.surface,
            color: accentColor,
            fontSize: 28,
            fontWeight: 600,
            whiteSpace: "nowrap",
            opacity: interpolate(
              frame,
              [highlight.start + 8, highlight.start + 8 + Math.round(fps / 2)],
              [0, 1],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
            ),
            translate: `0px ${
              interpolate(
                frame,
                [highlight.start + 8, highlight.start + 8 + Math.round(fps / 2)],
                [12, 0],
                { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
              ) + floatOffset(NODES.findIndex((n) => n.id === highlightNode.id))
            }px`,
          }}
        >
          {highlightNode.label}
        </Interactive.Div>
      ) : null}

      {layer === "overlay" && showClusterLabels
        ? CLUSTERS.map((cluster, i) => {
            const { px, py } = toPx(cluster.labelX, cluster.labelY, width, height);
            const start = clusterLabelStart + i * 15;
            const driftPeriod = fps * (5 + i);
            return (
              <Interactive.Div
                key={cluster.id}
                name={`Cluster label ${cluster.name}`}
                style={{
                  position: "absolute",
                  left: px,
                  top: py,
                  fontSize: 33,
                  fontWeight: 600,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "#C9C4BC",
                  whiteSpace: "nowrap",
                  opacity:
                    interpolate(frame, [start, start + Math.round(fps * 0.66)], [0, 1], {
                      extrapolateLeft: "clamp",
                      extrapolateRight: "clamp",
                      easing: easeOut,
                    }) *
                    clusterFade(cluster.id) *
                    0.9,
                  translate: `-50% ${
                    Math.sin((frame / driftPeriod) * Math.PI * 2 + i * 2.1) * 3
                  }px`,
                }}
              >
                {cluster.name}
              </Interactive.Div>
            );
          })
        : null}
    </AbsoluteFill>
  );
};
