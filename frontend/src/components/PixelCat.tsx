const SITTING_CAT = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 0],
  [0, 1, 4, 1, 0, 0, 0, 0, 1, 4, 1, 0],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 3, 1, 1, 1, 4, 1, 1, 1, 3, 1, 1],
  [1, 1, 1, 1, 2, 2, 2, 1, 1, 1, 1, 1],
  [0, 1, 1, 1, 5, 1, 5, 1, 1, 1, 1, 0],
  [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0],
  [0, 1, 1, 2, 2, 1, 1, 2, 2, 1, 1, 0],
  [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
  [0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0],
];

const SLEEPING_CAT = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 0],
  [0, 0, 1, 1, 4, 1, 1, 4, 1, 1, 0, 0],
  [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
  [0, 1, 1, 3, 1, 1, 1, 1, 3, 1, 1, 0],
  [0, 1, 1, 1, 1, 4, 1, 1, 1, 1, 1, 0],
  [0, 0, 1, 1, 1, 2, 2, 1, 1, 1, 0, 0],
  [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
];

const PLAYING_CAT = [
  [0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0],
  [1, 4, 1, 0, 0, 0, 0, 0, 1, 4, 1, 0],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 3, 1, 1, 1, 4, 1, 1, 1, 3, 1, 1],
  [1, 1, 1, 1, 2, 2, 2, 1, 1, 1, 1, 1],
  [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
  [0, 1, 1, 2, 2, 1, 1, 2, 2, 1, 1, 0],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
  [0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0],
  [0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0],
];

export type CatPose = "sitting" | "sleeping" | "playing";

const POSES: Record<CatPose, number[][]> = {
  sitting: SITTING_CAT,
  sleeping: SLEEPING_CAT,
  playing: PLAYING_CAT,
};

const SLEEPING_CATEGORIES = new Set(["language", "api", "database", "architecture"]);
const PLAYING_CATEGORIES = new Set(["color", "theme", "framework", "creative"]);

export function poseForCategory(category: string): CatPose {
  if (SLEEPING_CATEGORIES.has(category)) return "sleeping";
  if (PLAYING_CATEGORIES.has(category)) return "playing";
  return "sitting";
}

interface PixelCatProps {
  pose: CatPose;
  color: string;
  size: number;
}

export default function PixelCat({ pose, color, size }: PixelCatProps) {
  const grid = POSES[pose];
  const cols = 12;
  const cat = size * 2.3;
  const cell = cat / cols;
  const offset = -cat / 2;
  return (
    <g>
      {grid.map((row, r) =>
        row.map((cell_val, c) => {
          if (cell_val === 0) return null;
          let fill = color;
          if (cell_val === 2) fill = "#ffffff";
          if (cell_val === 3) fill = "#121115";
          if (cell_val === 4) fill = "#ff9bbd";
          if (cell_val === 5) fill = "#ffd21e";
          return (
            <rect
              key={`${r}-${c}`}
              x={offset + c * cell}
              y={offset + r * cell}
              width={cell + 0.15}
              height={cell + 0.15}
              fill={fill}
              shapeRendering="crispEdges"
            />
          );
        })
      )}
    </g>
  );
}
