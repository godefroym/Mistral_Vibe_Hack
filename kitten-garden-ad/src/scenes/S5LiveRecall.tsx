import {
  AbsoluteFill,
  HtmlInCanvas,
  Interactive,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { glow } from "@remotion/effects/glow";
import { Backdrop } from "../components/Backdrop";
import { Counter } from "../components/Counter";
import { GraphView } from "../components/GraphView";
import { TypeWriter } from "../components/TypeWriter";
import { RECALL_NODE_ID, nodeById, toPx } from "../data/graph";
import { COLORS, bodyScale, easeOut, fontFamily } from "../theme";

export const S5LiveRecall: React.FC<{
  accentColor: string;
  memoriesRecalled: number;
  tokensSaved: number;
}> = ({ accentColor, memoriesRecalled, tokensSaved }) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const k = bodyScale(width, height);

  const questionStart = 5;
  const pulseStart = 38;
  const highlightStart = 52;
  const answerStart = 75;
  // Storyboard: counters ding at absolute frame 690 (scene starts at 630)
  const countersStart = 58;

  const recallNode = nodeById(RECALL_NODE_ID);
  const nodePx = toPx(recallNode.x, recallNode.y, width, height);
  const bubbleWidth = Math.min(width * 0.72, 780);
  const vertical = height > width;

  const pulseRing = (start: number): React.CSSProperties => ({
    position: "absolute",
    left: nodePx.px - 40,
    top: nodePx.py - 40,
    width: 80,
    height: 80,
    borderRadius: "50%",
    border: `3px solid ${accentColor}`,
    scale: String(
      interpolate(frame, [start, start + fps], [0.2, width / 90], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
        easing: easeOut,
      }),
    ),
    opacity: interpolate(frame, [start, start + fps], [0.85, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: easeOut,
    }),
  });

  // In 9:16 the graph is lifted into the upper half to keep the chat and
  // counters on clean background.
  // Slow push into the graph as the recall happens
  const zoom = interpolate(frame, [0, 165], [1, 1.12], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: easeOut,
  });
  const graphShift: React.CSSProperties = vertical
    ? { scale: `${0.88 * zoom}`, translate: `0px ${-height * 0.16}px` }
    : { scale: String(zoom) };

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.black, fontFamily }}>
      <Backdrop />
      <AbsoluteFill style={graphShift}>
        <HtmlInCanvas
          name="Recall graph canvas"
          width={width}
          height={height}
          effects={[
            glow({ radius: 22, intensity: 1.1, color: accentColor, threshold: 0.2 }),
          ]}
        >
          <GraphView
            accentColor={accentColor}
            layer="geometry"
            baseOpacity={0.28}
            highlight={{ nodeId: RECALL_NODE_ID, start: highlightStart }}
          />
        </HtmlInCanvas>
        <GraphView
          accentColor={accentColor}
          layer="overlay"
          baseOpacity={1}
          highlight={{ nodeId: RECALL_NODE_ID, start: highlightStart }}
        />

        {/* The recall pulse radiating out from the memory that was hit */}
        <div style={pulseRing(pulseStart)} />
        <div style={pulseRing(pulseStart + Math.round(fps / 4))} />
      </AbsoluteFill>

      <AbsoluteFill
        style={{
          justifyContent: "center",
          alignItems: "center",
          flexDirection: "column",
          gap: 26 * k,
          // Pushed below the graph's recalled node so the chat never sits on it
          translate: `0px ${height * (vertical ? 0.1 : 0.14)}px`,
        }}
      >
        <Interactive.Div
          name="User bubble"
          style={{
            alignSelf: "flex-end",
            marginRight: (width - bubbleWidth) / 2,
            maxWidth: bubbleWidth,
            padding: `${18 * k}px ${30 * k}px`,
            borderRadius: 24,
            borderBottomRightRadius: 6,
            background: `linear-gradient(135deg, ${accentColor}, ${COLORS.orangeDeep})`,
            color: COLORS.white,
            fontSize: 42 * k,
            fontWeight: 600,
            opacity: interpolate(
              frame,
              [questionStart, questionStart + Math.round(fps / 3)],
              [0, 1],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
            ),
            translate: `0px ${interpolate(
              frame,
              [questionStart, questionStart + Math.round(fps / 3)],
              [24, 0],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
            )}px`,
          }}
        >
          <TypeWriter
            text="how do I run tests here?"
            startFrame={questionStart + 4}
            framesPerChar={1.1}
            caretColor={COLORS.white}
          />
        </Interactive.Div>

        <Interactive.Div
          name="Assistant bubble"
          style={{
            alignSelf: "flex-start",
            marginLeft: (width - bubbleWidth) / 2,
            maxWidth: bubbleWidth,
            padding: `${18 * k}px ${30 * k}px`,
            borderRadius: 24,
            borderBottomLeftRadius: 6,
            backgroundColor: COLORS.surface,
            border: `1px solid ${COLORS.surfaceBorder}`,
            color: COLORS.white,
            fontSize: 42 * k,
            fontWeight: 400,
            opacity: interpolate(
              frame,
              [answerStart, answerStart + Math.round(fps / 3)],
              [0, 1],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
            ),
            translate: `0px ${interpolate(
              frame,
              [answerStart, answerStart + Math.round(fps / 3)],
              [24, 0],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut },
            )}px`,
          }}
        >
          <TypeWriter
            text="uv run pytest — full suite, in parallel."
            startFrame={answerStart + 4}
            framesPerChar={1}
            caretColor={accentColor}
          />
        </Interactive.Div>
      </AbsoluteFill>

      <Interactive.Div
        name="Recall counters"
        style={{
          position: "absolute",
          bottom: vertical ? "10%" : "7%",
          left: 0,
          right: 0,
          display: "flex",
          flexDirection: vertical ? "column" : "row",
          justifyContent: "center",
          alignItems: "center",
          gap: vertical ? 36 : 140,
        }}
      >
        {/* SFX slot: counter ding at absolute frame 690 (public/sfx-ding.mp3) */}
        <Counter
          value={memoriesRecalled}
          label="memories recalled"
          startFrame={countersStart}
          accentColor={accentColor}
          numberSize={Math.max(64, 84 * k)}
          labelSize={Math.max(26, 30 * k)}
        />
        <Counter
          value={tokensSaved}
          label="context tokens saved"
          startFrame={countersStart}
          accentColor={accentColor}
          numberSize={Math.max(64, 84 * k)}
          labelSize={Math.max(26, 30 * k)}
        />
      </Interactive.Div>
    </AbsoluteFill>
  );
};
