import {
  AbsoluteFill,
  HtmlInCanvas,
  Interactive,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { chromaticAberration } from "@remotion/effects/chromatic-aberration";
import { pixelDissolve } from "@remotion/effects/pixel-dissolve";
import {
  COLORS,
  bodyScale,
  easeInOut,
  easeOut,
  TITLE,
  fontFamily,
  textScale,
} from "../theme";

export const S1Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const k = textScale(width, height);
  const b = bodyScale(width, height);
  const dissolveStart = Math.round(fps * 2.5);
  const dissolveEnd = dissolveStart + Math.round(fps * 1.33);

  const dissolveProgress = interpolate(frame, [dissolveStart, dissolveEnd], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: easeInOut,
  });
  // Very subtle RGB split, ramping in as the memory falls apart (hook only)
  const aberration = interpolate(
    frame,
    [dissolveStart - Math.round(fps / 6), dissolveStart + Math.round(fps / 2)],
    [0, 2],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeInOut },
  );

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.black, fontFamily }}>
      <HtmlInCanvas
        name="Hook headline canvas"
        width={width}
        height={height}
        effects={[
          chromaticAberration({ amount: aberration }),
          pixelDissolve({
            progress: dissolveProgress,
            columns: 64,
            rows: 36,
            seed: 7,
            feather: 0.15,
          }),
        ]}
      >
        <AbsoluteFill
          style={{
            justifyContent: "center",
            alignItems: "center",
            flexDirection: "column",
            gap: 18 * k,
            paddingLeft: width * 0.05,
            paddingRight: width * 0.05,
            textAlign: "center",
          }}
        >
          <Interactive.Div
            name="Hook line 1"
            style={{
              ...TITLE,
              fontWeight: 600,
              fontSize: 96 * k,
              color: COLORS.gray,
              opacity: interpolate(frame, [Math.round(fps / 6), Math.round(fps)], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
                easing: easeOut,
              }),
              translate: `0px ${interpolate(
                frame,
                [Math.round(fps / 6), Math.round(fps)],
                [40, 0],
                { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
              )}px`,
            }}
          >
            Your AI assistant
          </Interactive.Div>
          <Interactive.Div
            name="Hook line 2"
            style={{
              ...TITLE,
              fontSize: 152 * k,
              opacity: interpolate(
                frame,
                [Math.round(fps * 0.6), Math.round(fps * 1.43)],
                [0, 1],
                { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
              ),
              translate: `0px ${interpolate(
                frame,
                [Math.round(fps * 0.6), Math.round(fps * 1.43)],
                [40, 0],
                { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
              )}px`,
            }}
          >
            forgets everything.
          </Interactive.Div>
        </AbsoluteFill>
      </HtmlInCanvas>

      <Interactive.Div
        name="Hook subtitle"
        style={{
          position: "absolute",
          top: "68%",
          left: 0,
          right: 0,
          textAlign: "center",
          fontSize: 44 * b,
          fontWeight: 400,
          color: COLORS.gray,
          letterSpacing: "0.01em",
          opacity: interpolate(
            frame,
            [dissolveStart + Math.round(fps / 3), dissolveStart + Math.round(fps * 1.1)],
            [0, 1],
            { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
          ),
          translate: `0px ${interpolate(
            frame,
            [dissolveStart + Math.round(fps / 3), dissolveStart + Math.round(fps * 1.1)],
            [24, 0],
            { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
          )}px`,
        }}
      >
        every single session.
      </Interactive.Div>
    </AbsoluteFill>
  );
};
