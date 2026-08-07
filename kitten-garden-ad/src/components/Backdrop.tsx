import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS } from "../theme";

const STAR_COUNT = 42;

// Faint drifting dust in the deep-black background (2-4px drift over 60+ frames)
export const Backdrop: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.black }}>
      {Array.from({ length: STAR_COUNT }, (_, i) => {
        const x = random(`star-x-${i}`) * width;
        const y = random(`star-y-${i}`) * height;
        const r = 1 + random(`star-r-${i}`) * 1.6;
        const phase = random(`star-p-${i}`) * Math.PI * 2;
        const driftPeriod = fps * (3 + random(`star-d-${i}`) * 3);
        const drift = Math.sin((frame / driftPeriod) * Math.PI * 2 + phase) * 3;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: x,
              top: y,
              width: r * 2,
              height: r * 2,
              borderRadius: "50%",
              backgroundColor: COLORS.white,
              opacity: 0.05 + random(`star-o-${i}`) * 0.05,
              translate: `${drift}px ${drift * 0.6}px`,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};
