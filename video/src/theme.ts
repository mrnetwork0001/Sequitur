import { loadFont as loadSans } from "@remotion/google-fonts/Geist";
import { loadFont as loadMono } from "@remotion/google-fonts/GeistMono";
import { loadFont as loadSerif } from "@remotion/google-fonts/Newsreader";

/** Sequitur's three families (app/src/app/layout.tsx). */
export const sans = loadSans("normal", { weights: ["300", "400", "500", "600"], subsets: ["latin"] }).fontFamily;
export const mono = loadMono("normal", { weights: ["400", "500"], subsets: ["latin"] }).fontFamily;
export const serif = loadSerif("italic", { weights: ["400"], subsets: ["latin"] }).fontFamily;

/** The app's tokens (app/src/app/globals.css): ink desk, ember for A happens, tide for A doesn't. */
export const C = {
  bg: "#0a0a0b", sheet: "#0d0d0f", panel: "#101012", raised: "#17171a", line: "#1f1f23", lineStrong: "#2d2d33",
  fg: "#ecebe5", muted: "#a19f97", faint: "#6b6a64",
  a: "#f0a05a", aSoft: "#f6c08c", n: "#86b4dc", nSoft: "#b2d0ea",
  yes: "#74c69a", no: "#e5695e", warn: "#d9b45a",
  paper: "#f3f1ea", paperPanel: "#f8f7f2", paperLine: "#dcd8cd", paperInk: "#17171a", paperMuted: "#57554f", paperFaint: "#8a867c",
  aPaper: "#c2621a", nPaper: "#2f6ea5", yesPaper: "#2c8a57", noPaper: "#c2453a",
};

export type Tone = "dark" | "light" | "brand";
export const TONE: Record<Tone, { bg: string; ink: string; muted: string; line: string; pill: string }> = {
  dark: { bg: C.bg, ink: C.fg, muted: "rgba(236,235,229,0.55)", line: "rgba(236,235,229,0.14)", pill: "rgba(10,10,11,0.74)" },
  light: { bg: C.paper, ink: C.paperInk, muted: "rgba(23,23,26,0.55)", line: "rgba(23,23,26,0.14)", pill: "rgba(248,247,242,0.88)" },
  brand: { bg: C.a, ink: "#1a1009", muted: "rgba(26,16,9,0.7)", line: "rgba(26,16,9,0.2)", pill: "rgba(26,16,9,0.5)" },
};
export const SCENE_TONE: Record<string, Tone> = {
  open: "dark", problem: "light", pain: "light", turn: "brand", stack: "dark", split: "dark", worlds: "dark", lift: "dark", pmamm: "dark",
  refund: "light", try: "dark", trade: "dark", proof: "dark", rounds: "dark", agents: "dark", why: "light", close: "dark",
};
