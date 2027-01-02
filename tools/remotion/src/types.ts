export type Segment = {
  kind: "hook" | "claim" | "explain" | "tip" | "detail" | "cta";
  text: string;
  icons: string[];
  item?: number;
  n?: number;
  verdict?: "myth" | "fact";
  mark?: string | null;
  lead: number;
  s0: number;
  s1: number;
  dur: number;
  start: number;
  wt: number[];
};

export type Timeline = {
  total: number;
  fps: number;
  suspense: number;
  style?: "myth" | "tips";
  badge?: string;
  palette: number;
  handle: string;
  disclaimer: string;
  seed: number;
  segments: Segment[];
};

export type Palette = { bg1: string; bg2: string; blob: string[]; accent: string; pill: string };

// same 4 palettes as make_myth_short.py (theme % 4)
export const PALETTES: Palette[] = [
  { bg1: "#0f1b3d", bg2: "#3b1f5e", blob: ["#7b5cff", "#c2508a"], accent: "#ffd600", pill: "#ff4678" },
  { bg1: "#0b1f33", bg2: "#0f4c5c", blob: ["#1fb5a8", "#3c78ff"], accent: "#ffe628", pill: "#00b39b" },
  { bg1: "#24121c", bg2: "#5a2a2a", blob: ["#e0703a", "#b23a5a"], accent: "#fff05a", pill: "#ff5a32" },
  { bg1: "#0c2219", bg2: "#1d4d36", blob: ["#3fbf74", "#1c8fb0"], accent: "#ffe11e", pill: "#1ebe6e" },
];
