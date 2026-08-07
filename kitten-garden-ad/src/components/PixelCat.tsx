// Pixel grids copied verbatim from the shipping product
// (frontend/src/components/PixelCat.tsx) so the ad uses the real kittens.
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

// Same palette indices as the product: 2 white, 3 near-black, 4 pink, 5 yellow
const paletteFill = (value: number, color: string): string => {
  switch (value) {
    case 2:
      return "#ffffff";
    case 3:
      return "#121115";
    case 4:
      return "#ff9bbd";
    case 5:
      return "#ffd21e";
    default:
      return color;
  }
};

export const CAT_GRID_SIZE = 12;

export const catCells = (
  pose: CatPose,
): { row: number; col: number; value: number }[] => {
  const cells: { row: number; col: number; value: number }[] = [];
  POSES[pose].forEach((row, r) => {
    row.forEach((value, c) => {
      if (value !== 0) {
        cells.push({ row: r, col: c, value });
      }
    });
  });
  return cells;
};

export const catFill = paletteFill;

export const PixelCat: React.FC<{
  size: number;
  color: string;
  pose?: CatPose;
}> = ({ size, color, pose = "sitting" }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${CAT_GRID_SIZE} ${CAT_GRID_SIZE}`}
      style={{ shapeRendering: "crispEdges", display: "block" }}
    >
      {catCells(pose).map(({ row, col, value }) => (
        <rect
          key={`${row}-${col}`}
          x={col}
          y={row}
          width={1.05}
          height={1.05}
          fill={paletteFill(value, color)}
        />
      ))}
    </svg>
  );
};
