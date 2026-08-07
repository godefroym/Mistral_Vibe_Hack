import { AbsoluteFill, interpolate, Sequence, useVideoConfig } from "remotion";
import { Audio } from "@remotion/media";
import { staticFile } from "remotion";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { z } from "zod";
import { zColor } from "@remotion/zod-types";
import { S1Hook } from "./scenes/S1Hook";
import { S2Problem } from "./scenes/S2Problem";
import { S3Reveal } from "./scenes/S3Reveal";
import { S4LivingGraph } from "./scenes/S4LivingGraph";
import { S5LiveRecall } from "./scenes/S5LiveRecall";
import { S6Closing } from "./scenes/S6Closing";
import { ZoomIn } from "./components/ZoomIn";
import { easeInOut, fontFamily } from "./theme";

export const kittenGardenAdSchema = z.object({
  accentColor: zColor(),
  tagline: z.string(),
  memoriesRecalled: z.number().int().min(0),
  tokensSaved: z.number().int().min(0),
});

export type KittenGardenAdProps = z.infer<typeof kittenGardenAdSchema>;

export const kittenGardenAdDefaults: KittenGardenAdProps = {
  accentColor: "#FF8205",
  tagline: "Your agent never forgets.",
  memoriesRecalled: 3,
  tokensSaved: 1240,
};

// Fade transition length used everywhere in the film
const FADE = 15;

// Scene durations chosen so that, minus the 4 fade overlaps, the timeline is
// exactly 900 frames AND each scene's local frame 0 lands on its storyboard cue.
const SCENE_DURATIONS = {
  s1: 120,
  s2: 135,
  s3: 195,
  s4: 225,
  s5: 165,
  s6: 120,
} as const;

export const getAdDuration = (fps: number): number => {
  const fadeFrames = linearTiming({ durationInFrames: FADE }).getDurationInFrames({
    fps,
  });
  const sum = Object.values(SCENE_DURATIONS).reduce((a, b) => a + b, 0);
  // Four fades: S2→S3, S3→S4, S4→S5, S5→S6 (S1→S2 is a hard cut)
  return sum - fadeFrames * 4;
};

const fadeTransition = (
  <TransitionSeries.Transition
    presentation={fade()}
    timing={linearTiming({ durationInFrames: FADE, easing: easeInOut })}
  />
);

// Note: the zoom is done with <ZoomIn> inside each scene rather than a
// shader presentation like crossZoom(), which cannot wrap scenes that already
// render through <HtmlInCanvas> — it deadlocks on canvas resize.

export const KittenGardenAd: React.FC<KittenGardenAdProps> = ({
  accentColor,
  tagline,
  memoriesRecalled,
  tokensSaved,
}) => {
  const { fps, durationInFrames } = useVideoConfig();

  return (
    <AbsoluteFill style={{ backgroundColor: "#0E0E0E", fontFamily }}>
      <TransitionSeries name="Kitten Garden ad">
        <TransitionSeries.Sequence
          name="S1 Hook"
          durationInFrames={SCENE_DURATIONS.s1}
          premountFor={30}
        >
          <ZoomIn from={1.1}><S1Hook /></ZoomIn>
        </TransitionSeries.Sequence>

        {/* S1 → S2: hard cut on the disintegration */}

        <TransitionSeries.Sequence
          name="S2 Problem"
          durationInFrames={SCENE_DURATIONS.s2}
          premountFor={30}
        >
          <ZoomIn from={1.14}><S2Problem /></ZoomIn>
        </TransitionSeries.Sequence>

        {fadeTransition}

        <TransitionSeries.Sequence
          name="S3 Reveal"
          durationInFrames={SCENE_DURATIONS.s3}
          premountFor={30}
        >
          <ZoomIn from={1.22}>
            <S3Reveal accentColor={accentColor} />
          </ZoomIn>
        </TransitionSeries.Sequence>

        {fadeTransition}

        <TransitionSeries.Sequence
          name="S4 Living graph"
          durationInFrames={SCENE_DURATIONS.s4}
          premountFor={30}
        >
          <ZoomIn from={1.2} settle={6}>
            <S4LivingGraph accentColor={accentColor} />
          </ZoomIn>
        </TransitionSeries.Sequence>

        {fadeTransition}

        <TransitionSeries.Sequence
          name="S5 Live recall"
          durationInFrames={SCENE_DURATIONS.s5}
          premountFor={30}
        >
          <ZoomIn from={1.08}>
            <S5LiveRecall
              accentColor={accentColor}
              memoriesRecalled={memoriesRecalled}
              tokensSaved={tokensSaved}
            />
          </ZoomIn>
        </TransitionSeries.Sequence>

        {fadeTransition}

        <TransitionSeries.Sequence
          name="S6 Closing"
          durationInFrames={SCENE_DURATIONS.s6}
          premountFor={30}
        >
          <ZoomIn from={1.18}>
            <S6Closing
              accentColor={accentColor}
              tagline={tagline}
              durationInFrames={SCENE_DURATIONS.s6}
            />
          </ZoomIn>
        </TransitionSeries.Sequence>
      </TransitionSeries>

      <Sequence name="Soundtrack" premountFor={30}>
        <Audio
          src={staticFile("music.mp3")}
          volume={(f) =>
            interpolate(
              f,
              [0, fps, durationInFrames - fps, durationInFrames],
              [0, 0.9, 0.9, 0],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
            )
          }
        />
        {/* SFX slots (drop the files in public/ to enable):
            whoosh at frame 240 (reveal), node ticks across S4 (420-630),
            counter ding at frame 690 (S5). Left commented so the build never
            fails on missing optional assets. */}
      </Sequence>
    </AbsoluteFill>
  );
};
