import { Interactive, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { CAT_GRID_SIZE, catCells, catFill } from "./PixelCat";
import { COLORS, easeOut, easeOvershoot } from "../theme";

const CELLS = catCells("sitting");

export const BrandLogo: React.FC<{
  size: number;
  accentColor: string;
  // Frame at which the pixel-by-pixel build starts; negative = already built
  buildStart?: number;
}> = ({ size, accentColor, buildStart = -1 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pad = size * 0.1;
  const building = buildStart >= 0;
  const popDuration = Math.round(fps * 0.35);
  // The stagger spans a fixed window rather than a per-cell delay, so the
  // ~100-cell kitten builds as fast as a 30-cell glyph would.
  const buildWindow = Math.round(fps * 0.8);

  return (
    <Interactive.Div
      name="Brand logo"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.22,
        background: `linear-gradient(135deg, ${accentColor}, ${COLORS.orangeDeep})`,
        opacity: building
          ? interpolate(frame, [buildStart, buildStart + Math.round(fps / 3)], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
              easing: easeOut,
            })
          : 1,
        scale: building
          ? String(
              interpolate(frame, [buildStart, buildStart + Math.round(fps / 2)], [0.9, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
                easing: easeOut,
              }),
            )
          : "1",
      }}
    >
      <svg
        width={size - pad * 2}
        height={size - pad * 2}
        viewBox={`0 0 ${CAT_GRID_SIZE} ${CAT_GRID_SIZE}`}
        style={{
          position: "absolute",
          left: pad,
          top: pad,
          shapeRendering: "crispEdges",
        }}
      >
        {CELLS.map(({ row, col, value }, i) => {
          const isLast = i === CELLS.length - 1;
          const start = building
            ? buildStart +
              Math.round(fps / 8) +
              Math.round((i / CELLS.length) * buildWindow)
            : 0;
          const grow = building
            ? interpolate(frame, [start, start + popDuration], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
                // Single allowed overshoot: the last pixel snaps in
                easing: isLast ? easeOvershoot : easeOut,
              })
            : 1;
          return (
            <rect
              key={`${row}-${col}`}
              x={col + (1 - grow) / 2}
              y={row + (1 - grow) / 2}
              width={grow * 1.05}
              height={grow * 1.05}
              fill={catFill(value, COLORS.white)}
            />
          );
        })}
      </svg>
    </Interactive.Div>
  );
};
