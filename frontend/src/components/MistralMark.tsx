interface MistralMarkProps {
  size?: number;
}

// Mistral pixel "M": five vertical bars on a 5x5 grid, banded top-to-bottom
// from gold to red — the Le Chat logo.
export default function MistralMark({ size = 22 }: MistralMarkProps) {
  const cell = size / 5;
  const bands = ["#ffd21e", "#ffa724", "#ff8205", "#fa500f", "#e10500"];
  const cols = [0, 1, 2, 3, 4];
  // Which rows are "on" for each column, forming an M.
  const onRows: Record<number, number[]> = {
    0: [0, 1, 2, 3, 4],
    1: [0],
    2: [0, 1, 2],
    3: [0],
    4: [0, 1, 2, 3, 4],
  };
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label="Mistral">
      {cols.map((c) =>
        onRows[c].map((r) => (
          <rect
            key={`${c}-${r}`}
            x={c * cell}
            y={r * cell}
            width={cell + 0.5}
            height={cell + 0.5}
            fill={bands[r]}
          />
        ))
      )}
    </svg>
  );
}
