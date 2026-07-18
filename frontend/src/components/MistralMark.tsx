interface MistralMarkProps {
  size?: number;
}

// Mistral logo: white pixel "M" on a red-orange rounded tile.
const M_BITS = [
  [1, 1, 0, 0, 0, 0, 1, 1],
  [1, 1, 0, 0, 0, 0, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 0, 1, 1, 0, 1, 1],
  [1, 1, 0, 1, 1, 0, 1, 1],
  [1, 1, 0, 0, 0, 0, 1, 1],
  [0, 1, 1, 0, 0, 1, 1, 0],
];

export default function MistralMark({ size = 22 }: MistralMarkProps) {
  const cols = 8;
  const rows = M_BITS.length;
  const pad = size * 0.16;
  const cell = (size - pad * 2) / cols;
  const gridH = cell * rows;
  const topPad = (size - gridH) / 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label="Mistral">
      <rect x={0} y={0} width={size} height={size} rx={size * 0.2} fill="#fa3a15" />
      {M_BITS.map((row, r) =>
        row.map((on, c) =>
          on ? (
            <rect
              key={`${r}-${c}`}
              x={pad + c * cell}
              y={topPad + r * cell}
              width={cell + 0.4}
              height={cell + 0.4}
              fill="#ffffff"
            />
          ) : null
        )
      )}
    </svg>
  );
}
