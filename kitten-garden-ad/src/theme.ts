import { Easing } from "remotion";
import { loadFont } from "@remotion/google-fonts/Inter";

export const { fontFamily } = loadFont("normal", {
  weights: ["400", "600", "800"],
  subsets: ["latin"],
});

export const COLORS = {
  black: "#0E0E0E",
  cream: "#FBF7F0",
  orange: "#FF8205",
  orangeDeep: "#FA500F",
  orangeLight: "#FFA04D",
  gray: "#999999",
  grayDim: "#5A5A5A",
  white: "#FFFFFF",
  surface: "#1C1C1C",
  surfaceBorder: "#2A2A2A",
} as const;

// Sharp UI entrance (strong ease-out)
export const easeOut = Easing.bezier(0.16, 1, 0.3, 1);
// Editorial fade (in-out)
export const easeInOut = Easing.bezier(0.45, 0, 0.55, 1);
// Punctual overshoot — used at most twice in the whole film
export const easeOvershoot = Easing.bezier(0.34, 1.56, 0.64, 1);
// Exit (ease-in)
export const easeIn = Easing.bezier(0.7, 0, 0.84, 0);

export const TITLE = {
  fontWeight: 800,
  letterSpacing: "-0.03em",
  color: COLORS.white,
  lineHeight: 1.05,
} as const;

// Scales relative to the 1920x1080 master.
// Titles get a modest portrait boost — the longest headline must still clear
// the safe area. Body copy gets a bigger one, or it reads as tiny in 9:16.
const base = (width: number): number => Math.min(1, width / 1920);

export const textScale = (width: number, height = 1080): number =>
  height > width ? base(width) * 1.15 : base(width);

export const bodyScale = (width: number, height = 1080): number =>
  height > width ? base(width) * 1.6 : base(width);
