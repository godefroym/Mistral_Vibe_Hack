import { interpolate, useCurrentFrame } from "remotion";
import { easeOut } from "../theme";

export const GraphEdge: React.FC<{
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  drawStart: number;
  drawDuration: number;
  opacity?: number;
}> = ({ x1, y1, x2, y2, color, drawStart, drawDuration, opacity = 0.5 }) => {
  const frame = useCurrentFrame();
  const length = Math.hypot(x2 - x1, y2 - y1);

  return (
    <line
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      stroke={color}
      strokeWidth={2}
      strokeOpacity={opacity}
      strokeDasharray={length}
      strokeDashoffset={interpolate(
        frame,
        [drawStart, drawStart + drawDuration],
        [length, 0],
        {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: easeOut,
        },
      )}
    />
  );
};
