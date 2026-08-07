import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { easeOut } from "../theme";

// Every scene enters on a zoom that settles fast. This is where the film's
// zoom language lives: shader presentations such as crossZoom() cannot wrap
// scenes that render through <HtmlInCanvas>, so the motion is done in-scene.
export const ZoomIn: React.FC<{
  children: React.ReactNode;
  // Scale the scene starts at before settling to 1
  from?: number;
  // How long the settle takes, in seconds
  settle?: number;
}> = ({ children, from = 1.16, settle = 1.1 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <AbsoluteFill
      style={{
        scale: String(
          interpolate(frame, [0, Math.round(fps * settle)], [from, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: easeOut,
          }),
        ),
      }}
    >
      {children}
    </AbsoluteFill>
  );
};
