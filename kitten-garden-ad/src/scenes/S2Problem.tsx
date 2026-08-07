import {
  AbsoluteFill,
  HtmlInCanvas,
  Interactive,
  interpolate,
  random,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { vignette } from "@remotion/effects/vignette";
import { COLORS, easeInOut, easeOut, fontFamily, textScale } from "../theme";

const LINE_COUNT = 26;

export const S2Problem: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const k = textScale(width, height);

  const crushStart = fps * 2;
  const crushEnd = crushStart + Math.round(fps * 1.16);
  const crush = interpolate(frame, [crushStart, crushEnd], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: easeInOut,
  });
  const stampStart = crushStart + Math.round(fps * 0.5);
  const wallWidth = Math.min(width * 0.62, 900);

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.black, fontFamily }}>
      <HtmlInCanvas
        name="Problem scene canvas"
        width={width}
        height={height}
        effects={[vignette({ amount: 0.55, radius: 0.55, feather: 0.5 })]}
      >
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
          <Interactive.Div
            name="Conversation wall"
            style={{
              width: wallWidth,
              display: "flex",
              flexDirection: "column",
              gap: 14,
              scale: `1 ${1 - crush * 0.9}`,
              filter: `blur(${crush * 9}px) saturate(${1 - crush * 0.6})`,
              opacity: 1 - crush * 0.25,
              translate: `0px ${interpolate(
                frame,
                [0, crushStart + Math.round(fps / 2)],
                [height * 0.04, -height * 0.06],
                { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeInOut },
              )}px`,
            }}
          >
            {Array.from({ length: LINE_COUNT }, (_, i) => {
              const fromUser = i % 3 === 0;
              const w = 0.3 + random(`bar-${i}`) * 0.45;
              const appear = interpolate(
                frame,
                [i * 2, i * 2 + Math.round(fps / 2)],
                [0, 1],
                { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
              );
              return (
                <div
                  key={i}
                  style={{
                    alignSelf: fromUser ? "flex-end" : "flex-start",
                    width: `${w * 100}%`,
                    height: 22,
                    borderRadius: 11,
                    backgroundColor: fromUser ? "#4A4D52" : "#33363B",
                    opacity: appear,
                  }}
                />
              );
            })}
          </Interactive.Div>
        </AbsoluteFill>
      </HtmlInCanvas>

      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
        <Interactive.Div
          name="Lossy compaction stamp"
          style={{
            position: "relative",
            padding: `${18 * k}px ${44 * k}px`,
            border: `${Math.max(3, 5 * k)}px solid ${COLORS.orangeDeep}`,
            borderRadius: 10,
            color: COLORS.orangeDeep,
            fontSize: 84 * k,
            fontWeight: 800,
            letterSpacing: "0.06em",
            whiteSpace: "nowrap",
            rotate: "-7deg",
            opacity: interpolate(
              frame,
              [stampStart, stampStart + Math.round(fps / 5)],
              [0, 1],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
            ),
            scale: String(
              interpolate(
                frame,
                [stampStart, stampStart + Math.round(fps * 0.53)],
                [1.7, 1],
                { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
              ),
            ),
          }}
        >
          LOSSY COMPACTION
          <div
            style={{
              position: "absolute",
              left: "-2%",
              top: "50%",
              width: "104%",
              height: Math.max(4, 6 * k),
              backgroundColor: COLORS.orangeDeep,
              rotate: "-6deg",
              scale: `${interpolate(
                frame,
                [stampStart + Math.round(fps / 3), stampStart + Math.round(fps * 0.8)],
                [0, 1],
                { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
              )} 1`,
            }}
          />
        </Interactive.Div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
