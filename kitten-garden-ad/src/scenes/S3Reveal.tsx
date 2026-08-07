import {
  AbsoluteFill,
  HtmlInCanvas,
  Interactive,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { glow } from "@remotion/effects/glow";
import { BrandLogo } from "../components/BrandLogo";
import { TypeWriter } from "../components/TypeWriter";
import { COLORS, bodyScale, easeOut, TITLE, fontFamily, textScale } from "../theme";

// Stagger runs across the whole lockup, so the space is part of the sequence
const WORDMARK = "KITTEN GARDEN";

export const S3Reveal: React.FC<{ accentColor: string }> = ({ accentColor }) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const k = textScale(width, height);
  const b = bodyScale(width, height);

  // The mark lands almost immediately after the cut — it was the slowest beat
  const logoBuildStart = Math.round(fps / 8);
  const wordmarkStart = logoBuildStart + Math.round(fps * 1.3);
  const baselineStart = wordmarkStart + Math.round(fps * 1.2);
  // The halo breathes on a slow 4-second cycle
  const breathe = Math.sin((frame / (fps * 4)) * Math.PI * 2);

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.black, fontFamily }}>
      <HtmlInCanvas
        name="Reveal logo canvas"
        width={width}
        height={height}
        effects={[
          glow({
            radius: 26 + breathe * 10,
            intensity: 0.8 + breathe * 0.12,
            color: accentColor,
            threshold: 0.35,
          }),
        ]}
      >
        <AbsoluteFill
          style={{
            justifyContent: "center",
            alignItems: "center",
            flexDirection: "column",
            gap: 52 * k,
            translate: `0px ${-height * 0.06}px`,
          }}
        >
          <BrandLogo size={210 * k} accentColor={accentColor} buildStart={logoBuildStart} />
          <Interactive.Div
            name="Wordmark"
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: "0.06em",
              maxWidth: width * 0.86,
              ...TITLE,
              fontSize: (height > width ? 92 : 104) * k,
            }}
          >
            {[...WORDMARK].map((letter, i) => (
              <span
                key={i}
                style={{
                  display: "inline-block",
                  width: letter === " " ? "0.32em" : undefined,
                  opacity: interpolate(
                    frame,
                    [wordmarkStart + i * 2.5, wordmarkStart + i * 2.5 + Math.round(fps * 0.5)],
                    [0, 1],
                    { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
                  ),
                  translate: `0px ${interpolate(
                    frame,
                    [wordmarkStart + i * 2.5, wordmarkStart + i * 2.5 + Math.round(fps * 0.5)],
                    [30, 0],
                    { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
                  )}px`,
                }}
              >
                {letter}
              </span>
            ))}
          </Interactive.Div>
        </AbsoluteFill>
      </HtmlInCanvas>

      <Interactive.Div
        name="Reveal baseline"
        style={{
          position: "absolute",
          // Portrait keeps the baseline tucked under the lockup instead of
          // stranding it in the tall lower third
          top: height > width ? "56%" : "71%",
          left: 0,
          right: 0,
          textAlign: "center",
          fontSize: 42 * b,
          fontWeight: 400,
          color: COLORS.gray,
          letterSpacing: "0.01em",
        }}
      >
        <TypeWriter
          text="Persistent memory, as a living graph."
          startFrame={baselineStart}
          framesPerChar={1.3}
          caretColor={accentColor}
        />
      </Interactive.Div>

      {/* Cream flash: the single cream appearance of the film */}
      <AbsoluteFill
        style={{
          backgroundColor: COLORS.cream,
          pointerEvents: "none",
          opacity: interpolate(frame, [0, 4, Math.round(fps * 0.4)], [1, 1, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: easeOut,
          }),
        }}
      />
    </AbsoluteFill>
  );
};
