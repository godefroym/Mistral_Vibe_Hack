import { Interactive, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS, easeOut } from "../theme";

export const Counter: React.FC<{
  value: number;
  label: string;
  startFrame: number;
  accentColor: string;
  numberSize: number;
  labelSize: number;
}> = ({ value, label, startFrame, accentColor, numberSize, labelSize }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rampDuration = fps * 2;

  return (
    <Interactive.Div
      name={`Counter ${label}`}
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 6,
        opacity: interpolate(
          frame,
          [startFrame, startFrame + Math.round(fps / 2)],
          [0, 1],
          {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: easeOut,
          },
        ),
        translate: `0px ${interpolate(
          frame,
          [startFrame, startFrame + Math.round(fps / 2)],
          [24, 0],
          {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: easeOut,
          },
        )}px`,
      }}
    >
      <div
        style={{
          fontSize: numberSize,
          fontWeight: 800,
          letterSpacing: "-0.03em",
          color: accentColor,
          fontVariantNumeric: "tabular-nums",
          lineHeight: 1,
        }}
      >
        {Math.round(
          interpolate(frame, [startFrame, startFrame + rampDuration], [0, value], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: easeOut,
          }),
        ).toLocaleString("en-US")}
      </div>
      <div
        style={{
          fontSize: labelSize,
          fontWeight: 400,
          color: COLORS.gray,
          letterSpacing: "0.01em",
        }}
      >
        {label}
      </div>
    </Interactive.Div>
  );
};
