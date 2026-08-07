import { useCurrentFrame, useVideoConfig } from "remotion";

export const TypeWriter: React.FC<{
  text: string;
  startFrame: number;
  framesPerChar?: number;
  showCaret?: boolean;
  caretColor?: string;
  style?: React.CSSProperties;
}> = ({
  text,
  startFrame,
  framesPerChar = 1.4,
  showCaret = true,
  caretColor = "currentColor",
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const typed = Math.max(
    0,
    Math.min(text.length, Math.floor((frame - startFrame) / framesPerChar)),
  );
  const done = typed >= text.length;
  const doneAt = startFrame + text.length * framesPerChar;
  // Deterministic blink; caret disappears one second after typing completes
  const caretVisible =
    frame >= startFrame &&
    (!done || frame < doneAt + fps) &&
    Math.floor(frame / Math.max(1, Math.round(fps / 3))) % 2 === 0;

  return (
    <span style={style}>
      {text.slice(0, typed)}
      {showCaret ? (
        <span
          style={{
            display: "inline-block",
            width: "0.08em",
            height: "0.95em",
            marginLeft: "0.06em",
            verticalAlign: "-0.12em",
            backgroundColor: caretColor,
            opacity: caretVisible ? 1 : 0,
          }}
        />
      ) : null}
    </span>
  );
};
