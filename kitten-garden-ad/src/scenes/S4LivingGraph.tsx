import {
  AbsoluteFill,
  HtmlInCanvas,
  Interactive,
  interpolate,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { glow } from "@remotion/effects/glow";
import { Backdrop } from "../components/Backdrop";
import { GraphView } from "../components/GraphView";
import { COLORS, easeIn, easeOut, TITLE, fontFamily, textScale } from "../theme";

const CALLOUTS = ["Typed nodes", "Auto-clustered", "Toggleable"] as const;

const Callout: React.FC<{ text: string; k: number }> = ({ text, k }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const visible = Math.round(fps * 1.6);
  return (
    <Interactive.Div
      name={`Callout ${text}`}
      style={{
        position: "absolute",
        top: "4.5%",
        left: 0,
        right: 0,
        textAlign: "center",
        ...TITLE,
        fontSize: 72 * k,
        opacity:
          interpolate(frame, [0, Math.round(fps / 2)], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: easeOut,
          }) *
          interpolate(frame, [visible - Math.round(fps / 3), visible], [1, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: easeIn,
          }),
        translate: `0px ${interpolate(frame, [0, Math.round(fps / 2)], [26, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: easeOut,
        })}px`,
      }}
    >
      {text}
    </Interactive.Div>
  );
};

export const S4LivingGraph: React.FC<{ accentColor: string }> = ({ accentColor }) => {
  const { width, height, fps } = useVideoConfig();
  const k = textScale(width, height);

  const buildStart = 12;
  const labelStart = fps * 3;
  // Storyboard: callouts at absolute frames 480 / 530 / 580 (scene starts at 420)
  const calloutFrames = [60, 110, 160];
  const toggle = { cluster: "arch" as const, start: 165 };

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.black, fontFamily }}>
      <Backdrop />
      <AbsoluteFill>
        <HtmlInCanvas
          name="Living graph canvas"
          width={width}
          height={height}
          effects={[
            glow({ radius: 24, intensity: 1.2, color: accentColor, threshold: 0.2 }),
          ]}
        >
          <GraphView
            accentColor={accentColor}
            layer="geometry"
            buildStart={buildStart}
            toggle={toggle}
          />
        </HtmlInCanvas>
        <GraphView
          accentColor={accentColor}
          layer="overlay"
          showClusterLabels
          clusterLabelStart={labelStart}
          toggle={toggle}
        />
      </AbsoluteFill>
      {CALLOUTS.map((text, i) => (
        <Sequence
          key={text}
          name={`Callout ${text}`}
          from={calloutFrames[i]}
          durationInFrames={Math.round(fps * 1.6) + 2}
          layout="none"
        >
          <Callout text={text} k={k} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
