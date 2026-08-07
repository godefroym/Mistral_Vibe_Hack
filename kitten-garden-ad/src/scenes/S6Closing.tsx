import {
  AbsoluteFill,
  HtmlInCanvas,
  Interactive,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { vignette } from "@remotion/effects/vignette";
import { BrandLogo } from "../components/BrandLogo";
import {
  COLORS,
  bodyScale,
  easeInOut,
  easeOut,
  TITLE,
  fontFamily,
  textScale,
} from "../theme";

export const S6Closing: React.FC<{
  accentColor: string;
  tagline: string;
  durationInFrames: number;
}> = ({ accentColor, tagline, durationInFrames }) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const k = textScale(width, height);
  const b = bodyScale(width, height);

  const taglineStart = fps;
  const creditsStart = fps * 2;
  // Everything fades over the last 30 frames; the orange halo dies last
  const fadeOutStart = durationInFrames - fps;

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.black, fontFamily }}>
      {/* Orange halo behind the logo — the last light to go out */}
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
        <Interactive.Div
          name="Closing halo"
          style={{
            width: width * 0.55,
            height: width * 0.55,
            borderRadius: "50%",
            background: `radial-gradient(circle, ${accentColor}2E 0%, transparent 62%)`,
            scale: String(1 + Math.sin((frame / (fps * 5)) * Math.PI * 2) * 0.05),
            opacity:
              interpolate(frame, [0, fps], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
                easing: easeInOut,
              }) *
              interpolate(frame, [fadeOutStart + Math.round(fps / 3), durationInFrames - 2], [1, 0], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
                easing: easeInOut,
              }),
          }}
        />
      </AbsoluteFill>

      <HtmlInCanvas
        name="Closing scene canvas"
        width={width}
        height={height}
        effects={[vignette({ amount: 0.45, radius: 0.6, feather: 0.5 })]}
      >
        <AbsoluteFill
          style={{
            justifyContent: "center",
            alignItems: "center",
            flexDirection: "column",
            gap: 44 * k,
            opacity: interpolate(
              frame,
              [fadeOutStart, durationInFrames - Math.round(fps / 3)],
              [1, 0],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeInOut },
            ),
          }}
        >
          <Interactive.Div
            name="Closing logo lockup"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 36 * k,
              opacity: interpolate(frame, [Math.round(fps / 6), fps], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
                easing: easeInOut,
              }),
              scale: String(
                interpolate(frame, [Math.round(fps / 6), fps], [0.96, 1], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                  easing: easeOut,
                }),
              ),
            }}
          >
            <BrandLogo size={120 * k} accentColor={accentColor} />
            <div style={{ ...TITLE, fontSize: 84 * k, letterSpacing: "0.01em" }}>
              KITTEN GARDEN
            </div>
          </Interactive.Div>

          <Interactive.Div
            name="Closing tagline"
            style={{
              ...TITLE,
              fontSize: 132 * k,
              opacity: interpolate(
                frame,
                [taglineStart, taglineStart + Math.round(fps * 0.83)],
                [0, 1],
                { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
              ),
              translate: `0px ${interpolate(
                frame,
                [taglineStart, taglineStart + Math.round(fps * 0.83)],
                [30, 0],
                { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
              )}px`,
            }}
          >
            {tagline}
          </Interactive.Div>

          <Interactive.Div
            name="Closing credits"
            style={{
              fontSize: 30 * b,
              fontWeight: 400,
              color: COLORS.gray,
              letterSpacing: "0.04em",
              opacity: interpolate(
                frame,
                [creditsStart, creditsStart + Math.round(fps * 0.66)],
                [0, 0.9],
                { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeInOut },
              ),
            }}
          >
            Built on Mistral Vibe · mistral-embed · Neo4j
          </Interactive.Div>
        </AbsoluteFill>
      </HtmlInCanvas>
    </AbsoluteFill>
  );
};
